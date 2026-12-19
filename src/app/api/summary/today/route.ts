import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";
import { getLocalDateParts } from "@/lib/time";
import { getSummaryNewsSelectionFromDb } from "@/lib/rss-fetcher";
import { detectTopic } from "@/lib/filters";

export async function GET(req: NextRequest) {
  const user = await getAuthenticatedUser(req);
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const { dateStr } = getLocalDateParts();
  const supabase = getSupabaseAdmin();

  const { data: today } = await supabase
    .from("daily_summaries")
    .select("*")
    .eq("summary_date", dateStr)
    .maybeSingle();

  const savedIds = Array.isArray(today?.news_item_ids)
    ? (today.news_item_ids as string[]).filter((id) => typeof id === "string")
    : [];

  let todayNews = [];
  if (savedIds.length > 0) {
    const { data: exactRows } = await supabase
      .from("news_items")
      .select(
        "id, source_name, title, title_es, summary, summary_es, url, og_image_url, category, relevance_score, published_at, fetched_at"
      )
      .in("id", savedIds);

    const byId = new Map((exactRows || []).map((r) => [r.id, r]));
    todayNews = savedIds
      .map((id) => byId.get(id))
      .filter((r): r is NonNullable<typeof r> => Boolean(r))
      .map((r) => ({
        ...r,
        category: detectTopic(r.title, r.summary || "", r.category),
      }));
  } else {
    todayNews = await getSummaryNewsSelectionFromDb(24);
  }

  if (today) {
    return NextResponse.json({ summary: today, todayNews });
  }

  const { data: latest } = await supabase
    .from("daily_summaries")
    .select("*")
    .order("summary_date", { ascending: false })
    .limit(1)
    .maybeSingle();

  return NextResponse.json({ summary: latest || null, todayNews });
}
