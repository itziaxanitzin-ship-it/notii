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
    .order("cycle_hour", { ascending: false });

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
  const history = await Promise.all(
    previousCycles.map(async (prev) => {
      const { data: prevCands } = await supabase
        .from("cycle_candidates")
        .select("rank_order, news_items(id, source_name, title, title_es, url)")
        .eq("cycle_id", prev.id)
        .order("rank_order", { ascending: true });
      return {
        ...prev,
        candidates: prevCands || [],
      };
    })
  );

  return NextResponse.json({
    cycle,
    candidates: candidates || [],
    post: post || null,
    history,
  });
}
