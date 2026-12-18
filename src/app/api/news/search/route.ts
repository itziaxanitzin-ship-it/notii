import { NextRequest, NextResponse } from "next/server";
import Parser from "rss-parser";
import * as cheerio from "cheerio";
import { getAuthenticatedUser } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";
import { cleanTrackingUrl } from "@/lib/filters";
import { resolveGoogleNewsUrl } from "@/lib/google-news";

interface RssExtra {
  "media:content"?: { $?: { url?: string } } | Array<{ $?: { url?: string } }>;
  "media:thumbnail"?: { $?: { url?: string } } | Array<{ $?: { url?: string } }>;
  enclosure?: { url?: string; type?: string };
}

const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

const parser = new Parser<Record<string, unknown>, RssExtra>({
  timeout: 6000,
  headers: {
    "User-Agent": BROWSER_UA,
    Accept: "application/rss+xml, application/xml, text/xml, */*",
  },
  customFields: { item: ["media:content", "media:thumbnail"] },
});

function stripHtml(text = ""): string {
  return text.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function extractRssImage(item: Parser.Item & RssExtra): string | null {
  const pick = (m: RssExtra["media:content"]): string | null =>
    !m ? null : Array.isArray(m) ? m[0]?.$?.url || null : m.$?.url || null;
  const fromMedia = pick(item["media:content"]) || pick(item["media:thumbnail"]);
  if (fromMedia) return fromMedia;
  if (item.enclosure?.url && (!item.enclosure.type || item.enclosure.type.startsWith("image/"))) {
    return item.enclosure.url;
  }
  const match = (item.content || item.summary || "").match(/<img[^>]+src=["']([^"']+)["']/i);
  return match?.[1] || null;
}

async function importDirectUrl(rawUrl: string) {
  const cleanUrl = cleanTrackingUrl(rawUrl);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  const resp = await fetch(cleanUrl, {
    headers: { "User-Agent": BROWSER_UA },
    signal: controller.signal,
  });
  clearTimeout(timer);
  if (!resp.ok) throw new Error(`No se pudo abrir la página (HTTP ${resp.status})`);

  const html = await resp.text();
  const $ = cheerio.load(html.slice(0, 250_000));
  const title =
    $('meta[property="og:title"]').attr("content") ||
    $("title").text() ||
    cleanUrl;
  const summary =
    $('meta[property="og:description"]').attr("content") ||
    $('meta[name="description"]').attr("content") ||
    "";
  const ogImage =
    $('meta[property="og:image:secure_url"]').attr("content") ||
    $('meta[property="og:image"]').attr("content") ||
    null;

  const host = new URL(cleanUrl).hostname.replace(/^www\./, "");
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("news_items")
    .upsert(
      {
        source_name: host,
        title: stripHtml(title).slice(0, 240),
        url: cleanUrl,
        summary: stripHtml(summary).slice(0, 450),
        og_image_url: ogImage ? new URL(ogImage, cleanUrl).toString() : null,
        category: "general",
        relevance_score: 10,
        published_at: new Date().toISOString(),
      },
      { onConflict: "url" }
    )
    .select("id, source_name, title, title_es, summary, summary_es, url, og_image_url, category, published_at")
    .single();

  if (error) throw new Error(error.message);
  return data ? [data] : [];
}

export async function GET(req: NextRequest) {
  const user = await getAuthenticatedUser(req);
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const q = (req.nextUrl.searchParams.get("q") || "").trim();
  if (q.length < 2) {
    return NextResponse.json({ error: "Escribe al menos 2 caracteres." }, { status: 400 });
  }

  // Si pegaron un enlace directo (ej. https://deadline.com/...), importarlo al instante
  if (/^https?:\/\//i.test(q)) {
    try {
      const imported = await importDirectUrl(q);
      return NextResponse.json({ results: imported });
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "No se pudo leer esa URL." },
        { status: 400 }
      );
    }
  }

  const supabase = getSupabaseAdmin();
  const words = q
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length >= 2);
  const matchesAllWords = (text: string) => {
    const low = text.toLowerCase();
    return words.every((w) => low.includes(w));
  };

  // 1. Buscar en vivo dentro de nuestras fuentes RSS oficiales (hasta 30 notas por feed)
  const { data: sources } = await supabase
    .from("sources")
    .select("id, name, url, category, weight")
    .eq("is_active", true)
    .eq("type", "rss");

  if (sources && sources.length > 0) {
    const feedResults = await Promise.allSettled(
      sources.map(async (src) => {
        const parsed = await parser.parseURL(src.url);
        return { src, items: (parsed.items || []).slice(0, 30) };
      })
    );

    const matchedLive: Array<{
      source_id: string;
      source_name: string;
      title: string;
      url: string;
      summary: string;
      og_image_url: string | null;
      category: string;
      relevance_score: number;
      published_at: string;
    }> = [];

    for (const res of feedResults) {
      if (res.status !== "fulfilled") continue;
      const { src, items } = res.value;
      for (const item of items) {
        const title = stripHtml(item.title || "");
        const summary = stripHtml(item.contentSnippet || item.summary || "").slice(0, 450);
        const link = cleanTrackingUrl(item.link || "");
        if (!title || !link) continue;

        if (matchesAllWords(`${title} ${summary} ${link}`)) {
          matchedLive.push({
            source_id: src.id,
            source_name: src.name,
            title,
            url: link,
            summary,
            og_image_url: extractRssImage(item),
            category: src.category || "general",
            relevance_score: (src.weight ?? 2) * 2,
            published_at: item.isoDate ? new Date(item.isoDate).toISOString() : new Date().toISOString(),
          });
        }
      }
    }

    if (matchedLive.length > 0) {
      await supabase
        .from("news_items")
        .upsert(matchedLive, { onConflict: "url", ignoreDuplicates: true });
    }
  }

  // 2. Complementar también con Google News RSS (para noticias más viejas o fuera del top 30)
  try {
    const gnewsUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(
      `${q} (cine OR pelicula OR serie OR marvel OR dc OR movie OR film)`
    )}&hl=es-419&gl=MX&ceid=MX:es-419`;

    const feed = await parser.parseURL(gnewsUrl);
    const rawItems = (feed.items || []).slice(0, 10);
    const gnewsItems = (
      await Promise.all(
        rawItems.map(async (item) => {
          const rawSource = (item as unknown as { source?: { _?: string } | string }).source;
          const sourceLabel =
            typeof rawSource === "string"
              ? rawSource
              : rawSource?._ || item.creator || "Google News";
          const resolvedUrl = await resolveGoogleNewsUrl(cleanTrackingUrl(item.link || ""));
          return {
            source_name: sourceLabel,
            title: stripHtml(item.title || ""),
            url: resolvedUrl,
            summary: stripHtml(item.contentSnippet || item.summary || "").slice(0, 450),
            category: "general",
            relevance_score: 4,
            published_at: item.isoDate ? new Date(item.isoDate).toISOString() : new Date().toISOString(),
          };
        })
      )
    ).filter((it) => it.title && it.url);

    if (gnewsItems.length > 0) {
      await supabase
        .from("news_items")
        .upsert(gnewsItems, { onConflict: "url", ignoreDuplicates: true });
    }
  } catch {
    // Si Google News falla, seguimos con los resultados de fuentes oficiales
  }

  // 3. Buscar en la base de datos por palabra clave principal y filtrar todas las palabras
  const mainWord = (words[0] || q).replace(/[%_,()]/g, " ").trim();
  const { data: dbRows } = await supabase
    .from("news_items")
    .select("id, source_name, title, title_es, summary, summary_es, url, og_image_url, category, published_at")
    .or(`title.ilike.%${mainWord}%,title_es.ilike.%${mainWord}%,summary.ilike.%${mainWord}%,summary_es.ilike.%${mainWord}%,url.ilike.%${mainWord}%`)
    .order("published_at", { ascending: false, nullsFirst: false })
    .limit(40);

  const filtered = (dbRows || [])
    .filter((r) =>
      matchesAllWords(`${r.title} ${r.title_es || ""} ${r.summary || ""} ${r.summary_es || ""} ${r.url}`)
    )
    .slice(0, 20);

  return NextResponse.json({ results: filtered });
}
