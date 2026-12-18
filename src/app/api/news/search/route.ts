import { NextRequest, NextResponse } from "next/server";
import Parser from "rss-parser";
import { getAuthenticatedUser } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";
import { cleanTrackingUrl } from "@/lib/filters";

interface RssExtra {
  "media:content"?: { $?: { url?: string } } | Array<{ $?: { url?: string } }>;
  "media:thumbnail"?: { $?: { url?: string } } | Array<{ $?: { url?: string } }>;
  enclosure?: { url?: string; type?: string };
}

const parser = new Parser<Record<string, unknown>, RssExtra>({
  timeout: 3500,
  headers: { "User-Agent": "Mozilla/5.0 (compatible; NotiiBot/1.0)" },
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

export async function GET(req: NextRequest) {
  const user = await getAuthenticatedUser(req);
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const q = (req.nextUrl.searchParams.get("q") || "").trim();
  if (q.length < 2) {
    return NextResponse.json({ error: "Escribe al menos 2 caracteres." }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  const qLower = q.toLowerCase();
  const safeQ = q.replace(/[%_,()]/g, " ").trim();

  // Buscar en vivo dentro de nuestras fuentes RSS oficiales (sin Google News)
  const { data: sources } = await supabase
    .from("sources")
    .select("id, name, url, category, weight")
    .eq("is_active", true)
    .eq("type", "rss");

  if (sources && sources.length > 0) {
    const feedResults = await Promise.allSettled(
      sources.map(async (src) => {
        const parsed = await parser.parseURL(src.url);
        return { src, items: (parsed.items || []).slice(0, 15) };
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

        if (`${title} ${summary}`.toLowerCase().includes(qLower)) {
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

  // Devolver resultados desde la base de datos (excluyendo Google News)
  const { data: results } = await supabase
    .from("news_items")
    .select("id, source_name, title, title_es, summary, summary_es, url, og_image_url, category, published_at")
    .neq("source_name", "Google News")
    .or(`title.ilike.%${safeQ}%,title_es.ilike.%${safeQ}%,summary.ilike.%${safeQ}%,summary_es.ilike.%${safeQ}%`)
    .order("published_at", { ascending: false, nullsFirst: false })
    .limit(20);

  return NextResponse.json({ results: results || [] });
}
