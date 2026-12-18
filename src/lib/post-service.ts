import { getSupabaseAdmin } from "./supabase";
import { writePostDraft } from "./gemini";
import { collectImageOptions } from "./image-finder";
import { resolveGoogleNewsUrl } from "./google-news";

/**
 * Crea un post completo (copy + titular bicolor + opciones de imagen)
 * para un ciclo horario y una noticia seleccionada (manual o automática).
 */
export async function createPostForCycle(cycleId: string | null, newsItemId: string) {
  const supabase = getSupabaseAdmin();

  if (cycleId) {
    const { data: existing } = await supabase
      .from("posts")
      .select("*")
      .eq("cycle_id", cycleId)
      .eq("news_item_id", newsItemId)
      .maybeSingle();
    if (existing) return existing;
  }

  const { data: article, error: artErr } = await supabase
    .from("news_items")
    .select("*")
    .eq("id", newsItemId)
    .single();

  if (artErr || !article) {
    throw new Error("No se encontró la noticia seleccionada.");
  }

  const draft = await writePostDraft({
    source: article.source_name,
    title: article.title,
    titulo_es: article.title_es,
    summary: article.summary,
    resumen_es: article.summary_es,
  });

  const resolvedArticleUrl = await resolveGoogleNewsUrl(article.url);

  const { options, imdbId } = await collectImageOptions({
    articleUrl: resolvedArticleUrl,
    rssImageUrl: article.og_image_url,
    queryImagen: draft.query_imagen,
    title: article.title,
  });

  const defaultImg = options[0] || null;

  const payload = {
    cycle_id: cycleId,
    news_item_id: newsItemId,
    badge: draft.badge,
    titulo_blanco: draft.titulo_blanco,
    titulo_amarillo: draft.titulo_amarillo,
    post_copy: draft.post_copy,
    hashtags: draft.hashtags,
    selected_image_url: defaultImg?.url ?? null,
    image_source: defaultImg?.source ?? null,
    image_options_json: options,
  };

  const { data: post, error: postErr } = await supabase
    .from("posts")
    .insert(payload)
    .select("*")
    .single();

  if (postErr) {
    throw new Error(`Error al guardar el post: ${postErr.message}`);
  }

  await supabase
    .from("news_items")
    .update({
      used_for_post: true,
      imdb_id: imdbId || article.imdb_id,
    })
    .eq("id", newsItemId);

  return post;
}
