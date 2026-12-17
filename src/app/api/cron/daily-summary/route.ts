import { NextRequest, NextResponse } from "next/server";
import { verifyCronSecret } from "@/lib/auth";
import { ingestRssFeeds } from "@/lib/rss-fetcher";
import { generateDailySummary } from "@/lib/gemini";
import { getSupabaseAdmin } from "@/lib/supabase";
import { sendPushToAll } from "@/lib/push";
import { getLocalDateParts } from "@/lib/time";

export async function POST(req: NextRequest) {
  if (!verifyCronSecret(req)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const { dateStr } = getLocalDateParts();
  const supabase = getSupabaseAdmin();

  await ingestRssFeeds(24);

  const sinceIso = new Date(Date.now() - 24 * 3_600_000).toISOString();
  const { data: news } = await supabase
    .from("news_items")
    .select("title, summary, url, source_name, category")
    .gte("fetched_at", sinceIso)
    .order("relevance_score", { ascending: false })
    .limit(25);

  if (!news || news.length === 0) {
    return NextResponse.json({ ok: true, skipped: "Sin noticias para resumir" });
  }

  const summaryResult = await generateDailySummary(
    news.map((n) => ({
      title: n.title,
      summary: n.summary || "",
      url: n.url,
      source: n.source_name,
      category: n.category,
    }))
  );

  const { error } = await supabase.from("daily_summaries").upsert(
    {
      summary_date: dateStr,
      content_markdown: summaryResult.content_markdown,
      highlights_json: summaryResult.highlights_json,
      generated_at: new Date().toISOString(),
    },
    { onConflict: "summary_date" }
  );

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  await sendPushToAll({
    title: "Resumen de cine y geek del día listo",
    body: "Ya puedes revisar las noticias más relevantes de hoy.",
    url: "/?tab=resumen",
  });

  return NextResponse.json({ ok: true, dateStr, highlights: summaryResult.highlights_json.length });
}

export { POST as GET };
