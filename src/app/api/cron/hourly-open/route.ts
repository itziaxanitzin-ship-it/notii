import { NextRequest, NextResponse } from "next/server";
import { verifyCronSecret } from "@/lib/auth";
import { ingestRssFeeds, selectCycleCandidatesFromDb } from "@/lib/rss-fetcher";
import { populateCycleCandidates } from "@/lib/cycles";
import { getSupabaseAdmin } from "@/lib/supabase";
import { sendPushToAll } from "@/lib/push";
import { formatCycleSlot, getLocalDateParts } from "@/lib/time";

export async function POST(req: NextRequest) {
  if (!verifyCronSecret(req)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const { dateStr, hour, cycleMinute } = getLocalDateParts();
  const supabase = getSupabaseAdmin();

  let candidates = await selectCycleCandidatesFromDb(24);
  if (candidates.length === 0) {
    candidates = await ingestRssFeeds(24);
  }

  if (candidates.length === 0) {
    await supabase.from("hourly_cycles").upsert(
      {
        cycle_date: dateStr,
        cycle_hour: hour,
        cycle_minute: cycleMinute,
        status: "skipped",
        window_opens_at: new Date().toISOString(),
        window_closes_at: new Date(Date.now() + 10 * 60_000).toISOString(),
      },
      { onConflict: "cycle_date,cycle_hour,cycle_minute" }
    );
    return NextResponse.json({ ok: true, status: "skipped", reason: "Sin noticias nuevas" });
  }

  const { data: recentShown } = await supabase
    .from("news_items")
    .select("title")
    .eq("used_for_post", true)
    .order("fetched_at", { ascending: false })
    .limit(60);

  const now = new Date();
  const closesAt = new Date(now.getTime() + 10 * 60_000);

  const { data: cycle, error: cycleErr } = await supabase
    .from("hourly_cycles")
    .upsert(
      {
        cycle_date: dateStr,
        cycle_hour: hour,
        cycle_minute: cycleMinute,
        status: "waiting_selection",
        window_opens_at: now.toISOString(),
        window_closes_at: closesAt.toISOString(),
      },
      { onConflict: "cycle_date,cycle_hour,cycle_minute" }
    )
    .select("*")
    .single();

  if (cycleErr || !cycle) {
    return NextResponse.json({ error: cycleErr?.message || "Error creando ciclo" }, { status: 500 });
  }

  const { candidatesCount } = await populateCycleCandidates(
    cycle.id,
    candidates,
    (recentShown || []).map((r) => r.title),
    5
  );

  const pushResult = await sendPushToAll({
    title: `Elige noticia (${formatCycleSlot(hour, cycleMinute)})`,
    body: "Tienes 10 minutos para elegir la noticia y la imagen del próximo post.",
    url: "/?tab=ciclo",
  });

  return NextResponse.json({
    ok: true,
    cycleId: cycle.id,
    candidatesCount,
    pushResult,
  });
}

export { POST as GET };
