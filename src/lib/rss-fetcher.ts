import Parser from "rss-parser";
import { getSupabaseAdmin } from "./supabase";
import { cleanTrackingUrl, isExcludedArticle, isSimilarTitle, scoreArticle } from "./filters";

interface RssItemExtra {
  "media:content"?: { $?: { url?: string } } | Array<{ $?: { url?: string } }>;
  "media:thumbnail"?: { $?: { url?: string } } | Array<{ $?: { url?: string } }>;
  enclosure?: { url?: string; type?: string };
}

const parser = new Parser<Record<string, unknown>, RssItemExtra>({
  timeout: 12000,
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
  url: string;
  summary: string;
  og_image_url: string | null;
  category: string;
  relevance_score: number;
  published_at: string | null;
}

/**
 * Lee todas las fuentes RSS activas, aplica filtros negativos y scoring,
 * guarda las noticias nuevas en Supabase y devuelve las mejores candidatas.
 */
export async function ingestRssFeeds(maxAgeHours = 24): Promise<IngestedNewsItem[]> {
  const supabase = getSupabaseAdmin();

  const { data: sources, error: srcErr } = await supabase
    .from("sources")
    .select("id, name, url, category, weight")
    .eq("is_active", true)
    .eq("type", "rss");

  if (srcErr || !sources || sources.length === 0) {
    console.warn("No hay fuentes RSS activas:", srcErr?.message);
    return [];
  }

  const nowMs = Date.now();
  const cutoffMs = nowMs - maxAgeHours * 3_600_000;

  const feedResults = await Promise.allSettled(
    sources.map(async (src) => {
      const parsed = await parser.parseURL(src.url);
      return { src, items: (parsed.items || []).slice(0, 12) };
    })
  );

  // Títulos recientes en DB para evitar duplicados semánticos
  const sinceIso = new Date(nowMs - 48 * 3_600_000).toISOString();
  const { data: recentDb } = await supabase
    .from("news_items")
    .select("title, url")
    .gte("fetched_at", sinceIso);

  const existingUrls = new Set((recentDb || []).map((r) => r.url));
  const existingTitles = (recentDb || []).map((r) => r.title);

  const candidates: Array<{
    source_id: string;
    source_name: string;
    title: string;
    url: string;
    summary: string;
    og_image_url: string | null;
    category: string;
    relevance_score: number;
    published_at: string | null;
  }> = [];

  const seenUrls = new Set<string>();

  for (const res of feedResults) {
    if (res.status !== "fulfilled") continue;
    const { src, items } = res.value;

    for (const item of items) {
      const link = cleanTrackingUrl(item.link || "");
      const title = stripHtml(item.title || "");
      if (!link || !title || seenUrls.has(link) || existingUrls.has(link)) continue;

      const pubDate = item.isoDate || item.pubDate ? new Date(item.isoDate || item.pubDate!) : null;
      if (!pubDate || Number.isNaN(pubDate.getTime()) || pubDate.getTime() < cutoffMs) continue;

      const summary = stripHtml(item.contentSnippet || item.summary || "").slice(0, 500);
      if (isExcludedArticle(title, summary)) continue;

      if (existingTitles.some((t) => isSimilarTitle(title, t))) continue;
      if (candidates.some((c) => isSimilarTitle(title, c.title))) continue;

      seenUrls.add(link);
      const relevanceScore = scoreArticle(title, summary, src.weight ?? 2, pubDate, nowMs);

      candidates.push({
        source_id: src.id,
        source_name: src.name,
        title,
        url: link,
        summary,
        og_image_url: extractRssImage(item),
        category: src.category || "general",
        relevance_score: relevanceScore,
        published_at: pubDate.toISOString(),
      });
    }
  }

  candidates.sort((a, b) => b.relevance_score - a.relevance_score);
  const topCandidates = candidates.slice(0, 30);

  if (topCandidates.length > 0) {
    await supabase.from("news_items").upsert(topCandidates, { onConflict: "url", ignoreDuplicates: true });
  }

  const { data: freshRows } = await supabase
    .from("news_items")
    .select("id, source_name, title, url, summary, og_image_url, category, relevance_score, published_at")
    .eq("used_for_post", false)
    .gte("fetched_at", new Date(nowMs - maxAgeHours * 3_600_000).toISOString())
    .order("relevance_score", { ascending: false })
    .limit(20);

  return (freshRows || []) as IngestedNewsItem[];
}
