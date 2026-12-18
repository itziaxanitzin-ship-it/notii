import { NextRequest, NextResponse } from "next/server";
import * as cheerio from "cheerio";
import { getAuthenticatedUser } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";
import { cleanTrackingUrl } from "@/lib/filters";
import { readTextWithLimit, safeFetch } from "@/lib/safe-fetch";

const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

function stripHtml(text = ""): string {
  return text.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

async function importDirectUrl(rawUrl: string) {
  const cleanUrl = cleanTrackingUrl(rawUrl);
  const resp = await safeFetch(cleanUrl, {
    headers: { "User-Agent": BROWSER_UA },
    timeoutMs: 7000,
  });
  if (!resp.ok) throw new Error(`No se pudo abrir la página (HTTP ${resp.status})`);

  const html = await readTextWithLimit(resp, 500_000);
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

  // Si pegaron un enlace directo (ej. https://deadline.com/...), importarlo de forma segura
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

  // Buscar primero en la base de datos (news_items alimentada por los cron jobs)
  const mainWord = (words[0] || q).replace(/[%_,()]/g, " ").trim();
  const { data: dbRows } = await supabase
    .from("news_items")
    .select("id, source_name, title, title_es, summary, summary_es, url, og_image_url, category, published_at")
    .or(
      `title.ilike.%${mainWord}%,title_es.ilike.%${mainWord}%,summary.ilike.%${mainWord}%,summary_es.ilike.%${mainWord}%,url.ilike.%${mainWord}%`
    )
    .order("published_at", { ascending: false, nullsFirst: false })
    .limit(50);

  const filtered = (dbRows || [])
    .filter((r) =>
      matchesAllWords(`${r.title} ${r.title_es || ""} ${r.summary || ""} ${r.summary_es || ""} ${r.url}`)
    )
    .slice(0, 20);

  return NextResponse.json({ results: filtered });
}
