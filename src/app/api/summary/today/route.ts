import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";
import { getLocalDateParts } from "@/lib/time";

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

  if (today) {
    return NextResponse.json({ summary: today });
  }

  const { data: latest } = await supabase
    .from("daily_summaries")
    .select("*")
    .order("summary_date", { ascending: false })
    .limit(1)
    .maybeSingle();

  return NextResponse.json({ summary: latest || null });
}
