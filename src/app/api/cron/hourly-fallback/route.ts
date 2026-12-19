import { NextRequest, NextResponse } from "next/server";
import { verifyCronSecret } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";
import { createPostForCycle } from "@/lib/post-service";
import { sendPushToAll } from "@/lib/push";
import { formatCycleSlot } from "@/lib/time";

export async function POST(req: NextRequest) {
  if (!verifyCronSecret(req)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const supabase = getSupabaseAdmin();
  const nowIso = new Date().toISOString();

  const { data: expiredCycles, error } = await supabase
    .from("hourly_cycles")
    .select("id, cycle_hour, cycle_minute")
    .eq("status", "waiting_selection")
    .lte("window_closes_at", nowIso);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (!expiredCycles || expiredCycles.length === 0) {
    return NextResponse.json({ ok: true, processed: 0 });
  }

  let processed = 0;

  for (const cycle of expiredCycles) {
    const { data: topCandidate } = await supabase
      .from("cycle_candidates")
      .select("news_item_id")
      .eq("cycle_id", cycle.id)
      .order("rank_order", { ascending: true })
      .limit(1)
      .single();

    if (!topCandidate) {
      await supabase.from("hourly_cycles").update({ status: "skipped" }).eq("id", cycle.id);
      continue;
    }

    await createPostForCycle(cycle.id, topCandidate.news_item_id);

    await supabase
      .from("hourly_cycles")
      .update({
        status: "completed_auto",
        selected_news_id: topCandidate.news_item_id,
      })
      .eq("id", cycle.id);

    await sendPushToAll({
      title: `Post de las ${formatCycleSlot(cycle.cycle_hour, cycle.cycle_minute ?? 0)} listo`,
      body: "Venció la ventana de 10 min; se generó automáticamente con la noticia #1.",
      url: "/?tab=posts",
    });

    processed += 1;
  }

  return NextResponse.json({ ok: true, processed });
}

export { POST as GET };
