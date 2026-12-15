import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";
import { getLocalDateParts } from "@/lib/time";

export async function GET(req: NextRequest) {
  const user = await getAuthenticatedUser(req);
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const { dateStr } = getLocalDateParts();
  const supabase = getSupabaseAdmin();

  const { data: cycle } = await supabase
    .from("hourly_cycles")
    .select("*")
    .eq("cycle_date", dateStr)
    .order("cycle_hour", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!cycle) {
    return NextResponse.json({ cycle: null, candidates: [], post: null });
  }

  const [{ data: candidates }, { data: post }] = await Promise.all([
    supabase
      .from("cycle_candidates")
      .select("rank_order, news_items(id, source_name, title, title_es, summary, summary_es, url, og_image_url, category, relevance_score)")
      .eq("cycle_id", cycle.id)
      .order("rank_order", { ascending: true }),
    supabase.from("posts").select("*").eq("cycle_id", cycle.id).maybeSingle(),
  ]);

  return NextResponse.json({
    cycle,
    candidates: candidates || [],
    post: post || null,
  });
}
