import { NextRequest, NextResponse } from "next/server";
import { verifyCronSecret } from "@/lib/auth";
import { getAiCoverageStats, isExcludedArticle } from "@/lib/filters";
import { classifyPendingArticles } from "@/lib/gemini";
import { getSupabaseAdmin } from "@/lib/supabase";

const BATCH_SIZE = 18; // Lote de 15 a 20 notas por corrida

export async function POST(req: NextRequest) {
  if (!verifyCronSecret(req)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const supabase = getSupabaseAdmin();
  const nowMs = Date.now();
  const cutoff24hIso = new Date(nowMs - 24 * 3_600_000).toISOString();
  const cutoff48hIso = new Date(nowMs - 48 * 3_600_000).toISOString();

  const { data: rows24h, error: fetchErr } = await supabase
    .from("news_items")
    .select("id, source_name, title, summary, snippet, ai_classified_at, ai_attempts, fetched_at")
    .gte("fetched_at", cutoff24hIso)
    .order("fetched_at", { ascending: false })
    .limit(500);

  if (fetchErr) {
    console.error("[cron:classify] Error leyendo news_items:", fetchErr.message);
    return NextResponse.json({ error: fetchErr.message }, { status: 500 });
  }

  const all24h = rows24h || [];
  const coverageBefore = getAiCoverageStats(all24h);

  const pendingEligible = all24h.filter(
    (r) =>
      r.ai_classified_at === null &&
      (r.ai_attempts ?? 0) < 2 &&
      !isExcludedArticle(r.title, r.summary || r.snippet || "")
  );

  const pending_before = pendingEligible.length;

  if (pending_before === 0) {
    const classified_ratio_24h = Math.round(coverageBefore.ratio * 1000) / 10;
    console.log(
      "[cron:classify] Cola vacía.",
      JSON.stringify({
        pending_before: 0,
        processed: 0,
        failed: 0,
        pending_after: 0,
        classified_ratio_24h,
      })
    );
    return NextResponse.json({
      ok: true,
      pending_before: 0,
      processed: 0,
      failed: 0,
      pending_after: 0,
      classified_ratio_24h,
    });
  }

  const batch = pendingEligible.slice(0, BATCH_SIZE);

  // Consultar hasta 80 ai_story_key distintas de las últimas 48h ordenadas por recencia/source_count
  const { data: keyRows } = await supabase
    .from("news_items")
    .select("ai_story_key, fetched_at, source_count")
    .gte("fetched_at", cutoff48hIso)
    .not("ai_story_key", "is", null)
    .order("fetched_at", { ascending: false })
    .order("source_count", { ascending: false })
    .limit(200);

  const existingStoryKeys: string[] = [];
  const seenKeys = new Set<string>();
  for (const row of keyRows || []) {
    const k = row.ai_story_key?.trim();
    if (k && !seenKeys.has(k)) {
      seenKeys.add(k);
      existingStoryKeys.push(k);
      if (existingStoryKeys.length >= 80) break;
    }
  }

  const result = await classifyPendingArticles(
    batch.map((b) => ({
      id: b.id,
      source_name: b.source_name,
      title: b.title,
      snippet: (b.snippet || b.summary || "").slice(0, 220),
    })),
    existingStoryKeys,
    7000
  );

  // Ante HTTP 429 o timeout de red (AbortError): NO incrementar ai_attempts ni marcar ai_classified_at
  if (result.status === "rate_limited_or_timeout") {
    const classified_ratio_24h = Math.round(coverageBefore.ratio * 1000) / 10;
    console.warn("[cron:classify] Interrumpido por rate limit/timeout:", result.error);
    return NextResponse.json({
      ok: false,
      reason: result.error,
      pending_before,
      processed: 0,
      failed: 0,
      pending_after: pending_before,
      classified_ratio_24h,
    });
  }

  const attemptsById = new Map(batch.map((b) => [b.id, b.ai_attempts ?? 0]));
  let processed = 0;
  let failed = 0;

  if (result.status === "ok") {
    const nowIso = new Date().toISOString();
    for (const item of result.valid) {
      const { error: upErr } = await supabase
        .from("news_items")
        .update({
          ai_category: item.category,
          ai_editorial_score: item.editorial_score,
          ai_is_filler: item.is_filler,
          ai_story_key: item.story_key,
          ai_classified_at: nowIso,
        })
        .eq("id", item.id);

      if (upErr) {
        console.error("[cron:classify] Error guardando clasificación:", item.id, upErr.message);
        failed += 1;
      } else {
        processed += 1;
      }
    }
  } else if (result.status === "error") {
    console.warn("[cron:classify] Error Gemini:", result.error);
  }

  // Para JSON inválido o ítems inválidos/omitidos: incrementar ai_attempts = ai_attempts + 1
  for (const badId of result.invalidOrOmittedIds) {
    const nextAttempts = (attemptsById.get(badId) ?? 0) + 1;
    await supabase
      .from("news_items")
      .update({ ai_attempts: nextAttempts })
      .eq("id", badId);
    failed += 1;
  }

  // Recalcular métricas finales
  const stillPendingAfter = pendingEligible.filter((b) => {
    if (result.valid.some((v) => v.id === b.id)) return false;
    if (result.invalidOrOmittedIds.includes(b.id) && (b.ai_attempts ?? 0) + 1 >= 2) {
      return false;
    }
    return true;
  }).length;

  const classifiedAfter = coverageBefore.classified + processed;
  const classified_ratio_24h =
    coverageBefore.eligible > 0
      ? Math.round((classifiedAfter / coverageBefore.eligible) * 1000) / 10
      : 0;

  const metrics = {
    pending_before,
    processed,
    failed,
    pending_after: stillPendingAfter,
    classified_ratio_24h,
  };

  console.log("[cron:classify]", JSON.stringify(metrics));

  return NextResponse.json({
    ok: result.status === "ok",
    ...(result.error ? { warning: result.error } : {}),
    ...metrics,
  });
}

export { POST as GET };
