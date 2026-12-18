import { NextRequest, NextResponse } from "next/server";
import { verifyCronSecret } from "@/lib/auth";
import { ingestRssFeeds } from "@/lib/rss-fetcher";
import { proposeOptions } from "@/lib/gemini";
import { getSupabaseAdmin } from "@/lib/supabase";
import { sendPushToAll } from "@/lib/push";
import { getLocalDateParts } from "@/lib/time";

export async function POST(req: NextRequest) {
  if (!verifyCronSecret(req)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const { dateStr, hour } = getLocalDateParts();
  if (hour < 8 || hour > 19) {
    return NextResponse.json({ ok: true, skipped: "Fuera de horario (08:00-19:00)", hour });
  }

  const supabase = getSupabaseAdmin();
  const candidates = await ingestRssFeeds(24);

  if (candidates.length === 0) {
    await supabase.from("hourly_cycles").upsert(
      {
        cycle_date: dateStr,
        cycle_hour: hour,
        status: "skipped",
        window_opens_at: new Date().toISOString(),
        window_closes_at: new Date(Date.now() + 10 * 60_000).toISOString(),
      },
      { onConflict: "cycle_date,cycle_hour" }
    );
    return NextResponse.json({ ok: true, status: "skipped", reason: "Sin noticias nuevas" });
  }

  const { data: recentShown } = await supabase
    .from("news_items")
    .select("title")
    .eq("used_for_post", true)
    .order("fetched_at", { ascending: false })
    .limit(60);

  const { options } = await proposeOptions(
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
    (recentShown || []).map((r) => r.title)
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

  const pushResult = await sendPushToAll({
    title: `Elige noticia (${String(hour).padStart(2, "0")}:00)`,
    body: "Tienes 10 minutos para elegir la noticia y la imagen del próximo post.",
    url: "/?tab=ciclo",
  });

  return NextResponse.json({
    ok: true,
    cycleId: cycle.id,
    candidatesCount: candidateRows.length,
    pushResult,
  });
}

export { POST as GET };
