import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";
import { ingestRssFeeds } from "@/lib/rss-fetcher";
import { proposeOptions } from "@/lib/gemini";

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

  const { options } = await proposeOptions(
    available.map((c) => ({
      id: c.id,
      source: c.source_name,
      title: c.title,
      summary: c.summary,
      link: c.url,
      category: c.category,
      relevance_score: c.relevance_score,
    })),
    5,
    rejectedTitles
  );

  await supabase.from("cycle_candidates").delete().eq("cycle_id", cycleId);

  const candidateRows = [];
  for (let i = 0; i < options.length; i++) {
    const opt = options[i];
    const article = available[opt.index];
    if (!article) continue;

    await supabase
      .from("news_items")
      .update({ title_es: opt.titulo_es, summary_es: opt.resumen_es })
      .eq("id", article.id);

    candidateRows.push({
      cycle_id: cycleId,
      news_item_id: article.id,
      rank_order: i + 1,
    });
  }

  if (candidateRows.length === 0) {
    return NextResponse.json({
      ok: true,
      empty: true,
      message: "No hay más noticias nuevas para mostrar por ahora.",
    });
  }

  await supabase.from("cycle_candidates").insert(candidateRows);

  return NextResponse.json({
    ok: true,
    empty: false,
    candidatesCount: candidateRows.length,
  });
}
