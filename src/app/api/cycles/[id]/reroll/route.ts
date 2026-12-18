import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";
import { ingestRssFeeds } from "@/lib/rss-fetcher";
import { populateCycleCandidates } from "@/lib/cycles";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getAuthenticatedUser(req);
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const { id: cycleId } = await context.params;
  const supabase = getSupabaseAdmin();

  // Obtener las candidatas actuales para excluirlas (marcarlas como ya mostradas/descartadas)
  const { data: currentCands } = await supabase
    .from("cycle_candidates")
    .select("news_item_id, news_items(title)")
    .eq("cycle_id", cycleId);

  const rejectedIds = (currentCands || []).map((c) => c.news_item_id);
  const rejectedTitles = (currentCands || [])
    .map((c) => (c.news_items as unknown as { title?: string } | null)?.title)
    .filter((t): t is string => Boolean(t));

  if (rejectedIds.length > 0) {
    await supabase
      .from("news_items")
      .update({ used_for_post: true })
      .in("id", rejectedIds);
  }

  // Buscar noticias frescas excluyendo las ya usadas/descartadas
  const candidates = await ingestRssFeeds(24);
  const available = candidates.filter((c) => !rejectedIds.includes(c.id));

  if (available.length === 0) {
    return NextResponse.json({
      ok: true,
      empty: true,
      message: "No hay más noticias nuevas para mostrar por ahora.",
    });
  }

  const { candidatesCount } = await populateCycleCandidates(
    cycleId,
    available,
    rejectedTitles,
    5
  );

  if (candidatesCount === 0) {
    return NextResponse.json({
      ok: true,
      empty: true,
      message: "No hay más noticias nuevas para mostrar por ahora.",
    });
  }

  return NextResponse.json({
    ok: true,
    empty: false,
    candidatesCount,
  });
}
