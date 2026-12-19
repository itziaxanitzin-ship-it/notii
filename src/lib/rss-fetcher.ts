import Parser from "rss-parser";
import { getSupabaseAdmin } from "./supabase";
import {
  cleanTrackingUrl,
  CONFIG,
  dedupeByStoryAndAngle,
  detectStoryAngle,
  detectStoryKey,
  detectTopic,
  isExcludedArticle,
  isImportantMarvelDc,
  isSimilarTitle,
  pickBalanced,
  pickTopPerTopicAndNormalize,
  rescoreNewsRows,
  scoreArticle,
  selectSummaryNewsFromDb,
  USE_NEW_FILTERS,
  type StoryAngle,
  type Topic,
} from "./filters";

interface RssItemExtra {
  "media:content"?: { $?: { url?: string } } | Array<{ $?: { url?: string } }>;
  "media:thumbnail"?: { $?: { url?: string } } | Array<{ $?: { url?: string } }>;
  enclosure?: { url?: string; type?: string };
}

const parser = new Parser<Record<string, unknown>, RssItemExtra>({
  timeout: 4000,
  headers: { "User-Agent": "Mozilla/5.0 (compatible; NotiiBot/1.0)" },
  customFields: {
    item: ["media:content", "media:thumbnail"],
  },
});

function stripHtml(text = ""): string {
  return text.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function extractRssImage(item: Parser.Item & RssItemExtra): string | null {
  const pickMedia = (m: RssItemExtra["media:content"]): string | null => {
    if (!m) return null;
    if (Array.isArray(m)) return m[0]?.$?.url || null;
    return m.$?.url || null;
  };

  const fromMedia = pickMedia(item["media:content"]) || pickMedia(item["media:thumbnail"]);
  if (fromMedia) return fromMedia;

  if (item.enclosure?.url && (!item.enclosure.type || item.enclosure.type.startsWith("image/"))) {
    return item.enclosure.url;
  }

  const htmlSource = item.content || item.summary || "";
  const match = htmlSource.match(/<img[^>]+src=["']([^"']+)["']/i);
  return match?.[1] || null;
}

export interface IngestedNewsItem {
  id: string;
  source_name: string;
  title: string;
  title_es?: string | null;
  url: string;
  summary: string;
  summary_es?: string | null;
  og_image_url: string | null;
  category: string;
  relevance_score: number;
  normalized_score?: number;
  source_count?: number;
  published_at: string | null;
  fetched_at?: string | null;
  used_for_post?: boolean;
  last_shown_at?: string | null;
}

function countByTopic(items: Array<{ category: string }>): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const it of items) {
    counts[it.category] = (counts[it.category] || 0) + 1;
  }
  return counts;
}

/**
 * Ingesta pura de feeds RSS en paralelo: guarda hasta 60 artículos con detectTopic
 * y source_count, incrementa source_count de duplicados recientes de otras fuentes,
 * y limpia news_items no usados con más de 7 días.
 */
export async function ingestRssFeedsOnly(maxAgeHours = 24): Promise<{
  savedCount: number;
  emptyFeeds: string[];
  discardReasons: Record<string, number>;
}> {
  const supabase = getSupabaseAdmin();

  const { data: sources, error: srcErr } = await supabase
    .from("sources")
    .select("id, name, url, category, weight")
    .eq("is_active", true)
    .eq("type", "rss");

  if (srcErr || !sources || sources.length === 0) {
    console.warn("No hay fuentes RSS activas:", srcErr?.message);
    return { savedCount: 0, emptyFeeds: [], discardReasons: {} };
  }

  const nowMs = Date.now();
  const cutoffMs = nowMs - maxAgeHours * 3_600_000;

  const feedResults = await Promise.allSettled(
    sources.map(async (src) => {
      const parsed = await parser.parseURL(src.url);
      return { src, items: (parsed.items || []).slice(0, 25) };
    })
  );

  const emptyFeeds: string[] = [];
  const discardReasons: Record<string, number> = {};
  const bumpDiscard = (reason: string) => {
    discardReasons[reason] = (discardReasons[reason] || 0) + 1;
  };

  const sinceIso = new Date(nowMs - 48 * 3_600_000).toISOString();
  const { data: recentDb } = await supabase
    .from("news_items")
    .select("id, title, url, source_name, source_count")
    .gte("fetched_at", sinceIso);

  const existingUrls = new Set((recentDb || []).map((r) => r.url));
  const dbSourceBump = new Map<string, number>();

  interface RawCandidate {
    source_id: string;
    source_name: string;
    source_weight: number;
    source_volume: number;
    title: string;
    url: string;
    summary: string;
    og_image_url: string | null;
    topic: Topic;
    primaryStoryKey: string | null;
    angle: StoryAngle;
    pubDate: Date;
  }

  const rawItems: RawCandidate[] = [];
  const seenUrls = new Set<string>();

  for (let i = 0; i < feedResults.length; i++) {
    const res = feedResults[i];
    if (res.status !== "fulfilled") {
      emptyFeeds.push(sources[i].name);
      continue;
    }
    const { src, items } = res.value;
    if (items.length === 0) {
      emptyFeeds.push(src.name);
      continue;
    }

    const validForSource: RawCandidate[] = [];
    for (const item of items) {
      const link = cleanTrackingUrl(item.link || "");
      const title = stripHtml(item.title || "");
      if (!link || !title || seenUrls.has(link) || existingUrls.has(link)) continue;

      const pubDate = item.isoDate || item.pubDate ? new Date(item.isoDate || item.pubDate!) : null;
      if (!pubDate || Number.isNaN(pubDate.getTime()) || pubDate.getTime() < cutoffMs) continue;

      const summary = stripHtml(item.contentSnippet || item.summary || "").slice(0, 500);
      if (isExcludedArticle(title, summary)) {
        bumpDiscard("excluded_keyword");
        continue;
      }

      seenUrls.add(link);
      const topic = USE_NEW_FILTERS
        ? detectTopic(title, summary, src.category)
        : ((src.category || "general") as Topic);

      validForSource.push({
        source_id: src.id,
        source_name: src.name,
        source_weight: src.weight ?? 2,
        source_volume: 1,
        title,
        url: link,
        summary,
        og_image_url: extractRssImage(item),
        topic,
        primaryStoryKey: detectStoryKey(title, summary),
        angle: detectStoryAngle(title, summary),
        pubDate,
      });
    }

    const vol = Math.max(1, validForSource.length);
    for (const c of validForSource) {
      c.source_volume = vol;
      rawItems.push(c);
    }
  }

  if (emptyFeeds.length > 0) {
    console.warn("[ingest] Feeds con 0 notas o error:", emptyFeeds);
  }

  const candidates: Array<{
    source_id: string;
    source_name: string;
    title: string;
    url: string;
    summary: string;
    og_image_url: string | null;
    category: string;
    topic: Topic;
    source_count: number;
    sourceCount: number;
    relevance_score: number;
    published_at: string | null;
  }> = [];

  for (const item of rawItems) {
    const matchedDb = (recentDb || []).find((dbRow) => isSimilarTitle(item.title, dbRow.title));
    if (matchedDb) {
      if (matchedDb.source_name !== item.source_name) {
        const nextCount = (dbSourceBump.get(matchedDb.id) ?? matchedDb.source_count ?? 1) + 1;
        dbSourceBump.set(matchedDb.id, nextCount);
      }
      bumpDiscard("duplicate_db_title");
      continue;
    }
    if (candidates.some((c) => isSimilarTitle(item.title, c.title))) {
      bumpDiscard("duplicate_batch_title");
      continue;
    }

    const distinctSources = new Set<string>([item.source_name]);
    for (const other of rawItems) {
      if (other.source_name === item.source_name) continue;
      const sameStoryAndAngle =
        item.primaryStoryKey !== null &&
        other.primaryStoryKey === item.primaryStoryKey &&
        other.angle === item.angle;
      if (sameStoryAndAngle || isSimilarTitle(item.title, other.title)) {
        distinctSources.add(other.source_name);
      }
    }
    for (const dbRow of recentDb || []) {
      if (dbRow.source_name !== item.source_name && isSimilarTitle(item.title, dbRow.title)) {
        distinctSources.add(dbRow.source_name);
      }
    }

    if (
      USE_NEW_FILTERS &&
      item.topic === "marvel_dc" &&
      !isImportantMarvelDc(item.title, item.summary, distinctSources.size, item.source_name)
    ) {
      bumpDiscard("marvel_dc_not_important");
      continue;
    }

    const relevanceScore = scoreArticle(
      item.title,
      item.summary,
      item.source_weight,
      item.pubDate,
      nowMs,
      item.source_volume
    );

    candidates.push({
      source_id: item.source_id,
      source_name: item.source_name,
      title: item.title,
      url: item.url,
      summary: item.summary,
      og_image_url: item.og_image_url,
      category: item.topic,
      topic: item.topic,
      source_count: distinctSources.size,
      sourceCount: distinctSources.size,
      relevance_score: relevanceScore,
      published_at: item.pubDate.toISOString(),
    });
  }

  // Incrementar source_count de filas existentes que fueron replicadas por otra fuente en este lote
  for (const [id, nextCount] of dbSourceBump.entries()) {
    await supabase.from("news_items").update({ source_count: nextCount }).eq("id", id);
  }

  const deduped = USE_NEW_FILTERS ? dedupeByStoryAndAngle(candidates) : candidates;
  const topCandidates = deduped
    .sort((a, b) => b.relevance_score - a.relevance_score)
    .slice(0, 60)
    .map(({ topic: _topic, sourceCount: _sc, ...row }) => row);

  if (topCandidates.length > 0) {
    await supabase.from("news_items").upsert(topCandidates, { onConflict: "url", ignoreDuplicates: true });
  }

  const retentionIso = new Date(nowMs - CONFIG.retentionDays * 24 * 3_600_000).toISOString();
  await supabase
    .from("news_items")
    .delete()
    .eq("used_for_post", false)
    .lt("fetched_at", retentionIso);

  console.log("[ingest] Guardadas:", topCandidates.length, "| Descartes:", discardReasons);
  return { savedCount: topCandidates.length, emptyFeeds, discardReasons };
}

/**
 * Lee noticias recientes de Supabase y recalcula su relevance_score al vuelo
 * usando la misma función scoreArticle y los pesos actuales de sources.
 */
export async function fetchAndRescoreRecentNews(
  maxAgeHours = 24,
  onlyUnused = false
): Promise<IngestedNewsItem[]> {
  const supabase = getSupabaseAdmin();
  const nowMs = Date.now();
  const cutoffIso = new Date(nowMs - maxAgeHours * 3_600_000).toISOString();

  let query = supabase
    .from("news_items")
    .select(
      "id, source_name, title, title_es, url, summary, summary_es, og_image_url, category, relevance_score, source_count, published_at, fetched_at, used_for_post, last_shown_at"
    )
    .gte("fetched_at", cutoffIso)
    .order("fetched_at", { ascending: false })
    .limit(200);

  if (onlyUnused) {
    query = query.eq("used_for_post", false);
  }

  const [{ data: rows }, { data: sources }] = await Promise.all([
    query,
    supabase.from("sources").select("name, weight"),
  ]);

  const weightMap = new Map<string, number>();
  for (const s of sources || []) {
    weightMap.set(s.name, s.weight ?? 2);
  }

  return rescoreNewsRows((rows || []) as IngestedNewsItem[], weightMap, nowMs);
}

/**
 * Lee candidatos desde Supabase (sin hacer fetch RSS), recalcula scoreArticle al vuelo
 * y selecciona 15 balanceados respetando el cooldown de 6h (last_shown_at).
 */
export async function selectCycleCandidatesFromDb(maxAgeHours = 24): Promise<IngestedNewsItem[]> {
  const nowMs = Date.now();
  const allRows = await fetchAndRescoreRecentNews(maxAgeHours, true);

  if (!USE_NEW_FILTERS) {
    return [...allRows].sort((a, b) => b.relevance_score - a.relevance_score).slice(0, 15);
  }

  const filteredRows = allRows.filter((r) => {
    if (isExcludedArticle(r.title, r.summary || "")) return false;
    if (
      r.category === "marvel_dc" &&
      !isImportantMarvelDc(r.title, r.summary || "", r.source_count ?? 1, r.source_name)
    ) {
      return false;
    }
    return true;
  });

  const cooldownCutoffMs = nowMs - CONFIG.reshowCooldownHours * 3_600_000;
  const notRecentlyShown = filteredRows.filter(
    (r) => !r.last_shown_at || new Date(r.last_shown_at).getTime() < cooldownCutoffMs
  );
  const poolSource = notRecentlyShown.length >= CONFIG.cycleTotal ? notRecentlyShown : filteredRows;

  const normalizedPool = pickTopPerTopicAndNormalize(poolSource, CONFIG.poolPerTopic);
  const balanced = pickBalanced(
    normalizedPool,
    CONFIG.cycleTotal,
    CONFIG.quotasCycle,
    CONFIG.minScoreFloor
  );

  console.log(
    "[cycle-select] Disponibles:",
    countByTopic(normalizedPool),
    "-> Seleccionadas:",
    countByTopic(balanced)
  );

  return balanced;
}

/**
 * Helper compartido para el resumen diario: lee las últimas 24h recalculando scoreArticle
 * y devuelve exactamente las 15 noticias seleccionadas.
 */
export async function getSummaryNewsSelectionFromDb(maxAgeHours = 24): Promise<IngestedNewsItem[]> {
  const allRows = await fetchAndRescoreRecentNews(maxAgeHours, false);
  return selectSummaryNewsFromDb(allRows, CONFIG.summaryTotal);
}

/**
 * Mantiene compatibilidad para disparo manual: ingesta + selección.
 */
export async function ingestRssFeeds(maxAgeHours = 24): Promise<IngestedNewsItem[]> {
  await ingestRssFeedsOnly(maxAgeHours);
  return selectCycleCandidatesFromDb(maxAgeHours);
}
