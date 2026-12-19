import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";
import { getLocalDateParts } from "@/lib/time";

export async function GET(req: NextRequest) {
  const user = await getAuthenticatedUser(req);
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const { dateStr } = getLocalDateParts();
  const supabase = getSupabaseAdmin();

  const { data: todayCycles } = await supabase
    .from("hourly_cycles")
    .select("*")
    .eq("cycle_date", dateStr)
    .order("cycle_hour", { ascending: false })
    .order("cycle_minute", { ascending: false });

  const cycle = todayCycles?.[0] || null;

  if (!cycle) {
    return NextResponse.json({ cycle: null, candidates: [], post: null, history: [] });
  }

  const [{ data: candidates }, { data: post }] = await Promise.all([
    supabase
      .from("cycle_candidates")
      .select("rank_order, news_items(id, source_name, title, title_es, summary, summary_es, url, og_image_url, category, relevance_score)")
      .eq("cycle_id", cycle.id)
      .order("rank_order", { ascending: true }),
    supabase
      .from("posts")
      .select("*")
      .eq("cycle_id", cycle.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const previousCycles = (todayCycles || []).slice(1);
  const prevIds = previousCycles.map((c) => c.id);
  const { data: allPrevCands } =
    prevIds.length > 0
      ? await supabase
          .from("cycle_candidates")
          .select("cycle_id, rank_order, news_items(id, source_name, title, title_es, url)")
          .in("cycle_id", prevIds)
          .order("rank_order", { ascending: true })
      : { data: [] };

  const candsByCycle = new Map<string, typeof allPrevCands>();
  for (const row of allPrevCands || []) {
    const list = candsByCycle.get(row.cycle_id) || [];
    list.push(row);
    candsByCycle.set(row.cycle_id, list);
  }

  const history = previousCycles.map((prev) => ({
    ...prev,
    candidates: candsByCycle.get(prev.id) || [],
  }));

  return NextResponse.json({
    cycle,
    candidates: candidates || [],
    post: post || null,
    history,
  });
}
