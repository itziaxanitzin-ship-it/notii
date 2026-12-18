import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { ingestRssFeeds } from "@/lib/rss-fetcher";
import { generateDailySummary, proposeOptions } from "@/lib/gemini";
import { getSupabaseAdmin } from "@/lib/supabase";
import { getLocalDateParts } from "@/lib/time";

export async function POST(req: NextRequest) {
  const user = await getAuthenticatedUser(req);
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const action = body.action === "summary" ? "summary" : "cycle";

  const { dateStr, hour } = getLocalDateParts();
  const supabase = getSupabaseAdmin();

  const candidates = await ingestRssFeeds(24);

  if (action === "summary") {
    const sinceIso = new Date(Date.now() - 24 * 3_600_000).toISOString();
    const { data: news } = await supabase
      .from("news_items")
      .select("title, summary, url, source_name, category")
      .gte("fetched_at", sinceIso)
      .order("relevance_score", { ascending: false })
      .limit(25);

    if (!news || news.length === 0) {
      return NextResponse.json({ error: "No se encontraron noticias recientes en los feeds." }, { status: 404 });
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

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, action: "summary" });
  }

  // action === "cycle" (permite probar fuera del horario 08:00-19:00)
  if (candidates.length === 0) {
    return NextResponse.json({ error: "No hay noticias nuevas en los feeds RSS." }, { status: 404 });
  }

  const { options, geminiError } = await proposeOptions(
    candidates.map((c) => ({
      id: c.id,
      source: c.source_name,
      title: c.title,
      summary: c.summary,
      link: c.url,
      category: c.category,
      relevance_score: c.relevance_score,
    })),
    5,
    []
  );

  const now = new Date();
  const closesAt = new Date(now.getTime() + 10 * 60_000);

  const { data: cycle, error: cycleErr } = await supabase
    .from("hourly_cycles")
    .upsert(
      {
        cycle_date: dateStr,
        cycle_hour: hour,
        status: "waiting_selection",
        window_opens_at: now.toISOString(),
        window_closes_at: closesAt.toISOString(),
      },
      { onConflict: "cycle_date,cycle_hour" }
    )
    .select("*")
    .single();

  if (cycleErr || !cycle) {
    return NextResponse.json({ error: cycleErr?.message || "Error creando ciclo" }, { status: 500 });
  }

  await supabase.from("cycle_candidates").delete().eq("cycle_id", cycle.id);

  const candidateRows = [];
  for (let i = 0; i < options.length; i++) {
    const opt = options[i];
    const article = candidates[opt.index];
    if (!article) continue;

    await supabase
      .from("news_items")
      .update({ title_es: opt.titulo_es, summary_es: opt.resumen_es })
      .eq("id", article.id);

    candidateRows.push({
      cycle_id: cycle.id,
      news_item_id: article.id,
      rank_order: i + 1,
    });
  }

  if (candidateRows.length > 0) {
    await supabase.from("cycle_candidates").insert(candidateRows);
  }

  return NextResponse.json({
    ok: true,
    action: "cycle",
    cycleId: cycle.id,
    warning: geminiError ? `Gemini falló: ${geminiError}` : undefined,
  });
}
