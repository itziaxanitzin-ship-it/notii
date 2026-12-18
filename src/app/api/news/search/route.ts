import { NextRequest, NextResponse } from "next/server";
import Parser from "rss-parser";
import { getAuthenticatedUser } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";
import { cleanTrackingUrl } from "@/lib/filters";

const parser = new Parser({
  timeout: 4000,
  headers: { "User-Agent": "Mozilla/5.0 (compatible; NotiiBot/1.0)" },
});

function stripHtml(text = ""): string {
  return text.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

export async function GET(req: NextRequest) {
  const user = await getAuthenticatedUser(req);
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const q = (req.nextUrl.searchParams.get("q") || "").trim();
  if (q.length < 2) {
    return NextResponse.json({ error: "Escribe al menos 2 caracteres." }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  const safeQ = q.replace(/[%_,()]/g, " ").trim();

  // 1. Buscar en noticias ya guardadas
  const { data: dbMatches } = await supabase
    .from("news_items")
    .select("id, source_name, title, title_es, summary, summary_es, url, og_image_url, category, published_at")
    .or(`title.ilike.%${safeQ}%,title_es.ilike.%${safeQ}%,summary.ilike.%${safeQ}%,summary_es.ilike.%${safeQ}%`)
    .order("fetched_at", { ascending: false })
    .limit(10);

  // 2. Buscar también en vivo vía Google News RSS (cine/series/geek) para ampliar resultados
  try {
    const gnewsUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(
      `${q} (cine OR pelicula OR serie OR marvel OR dc OR estreno)`
    )}&hl=es-419&gl=MX&ceid=MX:es-419`;

    const feed = await parser.parseURL(gnewsUrl);
    const liveItems = (feed.items || []).slice(0, 8).map((item) => ({
      source_name: item.creator || "Google News",
      title: stripHtml(item.title || ""),
      title_es: stripHtml(item.title || ""),
      url: cleanTrackingUrl(item.link || ""),
      summary: stripHtml(item.contentSnippet || item.summary || "").slice(0, 400),
      summary_es: stripHtml(item.contentSnippet || item.summary || "").slice(0, 400),
      category: "general",
      relevance_score: 5,
      published_at: item.isoDate ? new Date(item.isoDate).toISOString() : new Date().toISOString(),
    })).filter((it) => it.title && it.url);

    if (liveItems.length > 0) {
      await supabase
        .from("news_items")
        .upsert(liveItems, { onConflict: "url", ignoreDuplicates: true });
    }
  } catch {
    // Si Google News falla o hace timeout, devolvemos al menos los de la DB
  }

  const { data: combined } = await supabase
    .from("news_items")
    .select("id, source_name, title, title_es, summary, summary_es, url, og_image_url, category, published_at")
    .or(`title.ilike.%${safeQ}%,title_es.ilike.%${safeQ}%,summary.ilike.%${safeQ}%,summary_es.ilike.%${safeQ}%`)
    .order("fetched_at", { ascending: false })
    .limit(15);

  return NextResponse.json({ results: combined || dbMatches || [] });
}
