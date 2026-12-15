import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";
import { createPostForCycle } from "@/lib/post-service";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getAuthenticatedUser(req);
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const { id: cycleId } = await context.params;
  const body = await req.json().catch(() => ({}));
  const newsItemId = String(body.newsItemId || "").trim();

  if (!newsItemId) {
    return NextResponse.json({ error: "Falta newsItemId" }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  const { data: cycle } = await supabase
    .from("hourly_cycles")
    .select("id, status")
    .eq("id", cycleId)
    .single();

  if (!cycle) {
    return NextResponse.json({ error: "Ciclo no encontrado" }, { status: 404 });
  }

  const post = await createPostForCycle(cycleId, newsItemId);

  await supabase
    .from("hourly_cycles")
    .update({
      status: "completed_manual",
      selected_news_id: newsItemId,
    })
    .eq("id", cycleId);

  return NextResponse.json({ post });
}
