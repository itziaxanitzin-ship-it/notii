import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";
import { getLocalDateParts } from "@/lib/time";

export async function GET(req: NextRequest) {
  const user = await getAuthenticatedUser(req);
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const { dateStr } = getLocalDateParts();
  const supabase = getSupabaseAdmin();
  const sinceIso = new Date(Date.now() - 24 * 3_600_000).toISOString();

  const [{ data: today }, { data: todayNews }] = await Promise.all([
    supabase
      .from("daily_summaries")
      .select("*")
      .eq("summary_date", dateStr)
      .maybeSingle(),
    supabase
      .from("news_items")
      .select("id, source_name, title, title_es, summary, summary_es, url, og_image_url, category, relevance_score, published_at, fetched_at")
      .gte("fetched_at", sinceIso)
      .order("fetched_at", { ascending: false })
      .limit(80),
  ]);

  if (today) {
    return NextResponse.json({ summary: today, todayNews: todayNews || [] });
  }

  const { data: latest } = await supabase
    .from("daily_summaries")
    .select("*")
    .order("summary_date", { ascending: false })
    .limit(1)
    .maybeSingle();

  return NextResponse.json({ summary: latest || null, todayNews: todayNews || [] });
}
