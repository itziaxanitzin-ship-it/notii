import { getSupabaseAdmin } from "./supabase";
import { proposeOptions } from "./gemini";
import type { IngestedNewsItem } from "./rss-fetcher";

/**
 * Selects top candidate articles via Gemini, updates their Spanish translations
 * in news_items, and replaces the cycle_candidates rows for the given cycle.
 */
export async function populateCycleCandidates(
  cycleId: string,
  available: IngestedNewsItem[],
  shownTitles: string[] = [],
  count = 5
): Promise<{ candidatesCount: number; geminiError?: string }> {
  const supabase = getSupabaseAdmin();

  const { options, geminiError } = await proposeOptions(
    available.map((c) => ({
      id: c.id,
      source: c.source_name,
      title: c.title,
      summary: c.summary,
      link: c.url,
      category: c.category,
      relevance_score: c.relevance_score,
      source_count: c.source_count,
    })),
    count,
    shownTitles
  );

  await supabase.from("cycle_candidates").delete().eq("cycle_id", cycleId);

  const candidateRows: Array<{
    cycle_id: string;
    news_item_id: string;
    rank_order: number;
  }> = [];

  const nowIso = new Date().toISOString();
  for (let i = 0; i < options.length; i++) {
    const opt = options[i];
    const article = available[opt.index];
    if (!article) continue;

    await supabase
      .from("news_items")
      .update({
        title_es: opt.titulo_es,
        summary_es: opt.resumen_es,
        last_shown_at: nowIso,
      })
      .eq("id", article.id);

    candidateRows.push({
      cycle_id: cycleId,
      news_item_id: article.id,
      rank_order: i + 1,
    });
  }

  if (candidateRows.length > 0) {
    await supabase.from("cycle_candidates").insert(candidateRows);
  }

  return { candidatesCount: candidateRows.length, geminiError };
}
