import {
  CONFIG,
  detectStoryKey,
  isRumorArticle,
  type Topic,
} from "./filters";

const DEFAULT_MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent";

export interface CandidateArticle {
  id?: string;
  source: string;
  title: string;
  title_es?: string | null;
  summary: string;
  summary_es?: string | null;
  link: string;
  category: string;
  relevance_score: number;
  source_count?: number;
}

export interface ProposedOption {
  index: number;
  titulo_es: string;
  resumen_es: string;
}

export interface GeneratedPostDraft {
  badge: string;
  titulo_blanco: string;
  titulo_amarillo: string;
  query_imagen: string;
  post_copy: string;
  hashtags: string;
}

export interface DailyHighlight {
  category: string;
  title: string;
  summary: string;
  url: string;
  source: string;
}

export interface DailySummaryResult {
  content_markdown: string;
  highlights_json: DailyHighlight[];
}

async function callGeminiJson<T>(
  prompt: string,
  temperature = 0.4,
  timeoutMs = 8000
): Promise<T> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("Falta GEMINI_API_KEY en las variables de entorno.");
  }

  const url = GEMINI_URL.replace("{model}", DEFAULT_MODEL);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let resp: Response;
  try {
    resp = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: "application/json",
          temperature,
        },
      }),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Gemini HTTP ${resp.status}: ${errText.slice(0, 200)}`);
  }

  const data = await resp.json();
  const rawText: string = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
  const cleaned = rawText.replace(/^```(?:json)?\s*|\s*```$/g, "").trim();
  return JSON.parse(cleaned) as T;
}

function pickFiveDiverseCandidates(
  candidates: CandidateArticle[],
  n = 5
): Array<{ origIndex: number; item: CandidateArticle; isRumor: boolean }> {
  const rankScore = (c: CandidateArticle) =>
    c.relevance_score + Math.min(4, Math.max(0, (c.source_count ?? 1) - 1));

  const ranked = candidates
    .map((item, origIndex) => ({ item, origIndex, rank: rankScore(item) }))
    .sort((a, b) => b.rank - a.rank);

  const selected: Array<{ origIndex: number; item: CandidateArticle; isRumor: boolean }> = [];
  const usedIdx = new Set<number>();
  const usedKeys = new Set<string>();
  const usedTopics = new Set<string>();
  let marvelCount = 0;

  const canTake = (c: CandidateArticle, origIndex: number): boolean => {
    if (usedIdx.has(origIndex)) return false;
    if (c.category === "marvel_dc" && marvelCount >= CONFIG.maxMarvelInOptions) return false;
    const key = detectStoryKey(c.title, c.summary);
    if (key && usedKeys.has(key)) return false;
    return true;
  };

  const take = (c: CandidateArticle, origIndex: number) => {
    const key = detectStoryKey(c.title, c.summary);
    usedIdx.add(origIndex);
    usedTopics.add(c.category);
    if (key) usedKeys.add(key);
    if (c.category === "marvel_dc") marvelCount += 1;
    selected.push({ origIndex, item: c, isRumor: isRumorArticle(c.title, c.summary) });
  };

  // Tomar en orden de score crudo + bono sourceCount, reservando huecos para >= 3 temas
  for (const { item, origIndex } of ranked) {
    if (selected.length >= n) break;
    if (!canTake(item, origIndex)) continue;

    const slotsLeftAfter = n - selected.length - 1;
    const topicsNeeded = Math.max(0, CONFIG.minDistinctTopicsInOptions - usedTopics.size);
    const introducesNewTopic = !usedTopics.has(item.category);

    if (!introducesNewTopic && slotsLeftAfter < topicsNeeded) {
      continue;
    }
    take(item, origIndex);
  }

  // Relleno de respaldo si aún faltan
  for (const { item, origIndex } of ranked) {
    if (selected.length >= n) break;
    if (!canTake(item, origIndex)) continue;
    take(item, origIndex);
  }

  return selected;
}

/**
 * El código ya eligió las 5 opciones balanceadas; Gemini únicamente traduce
 * y redacta titulo_es / resumen_es en 1 intento (timeout 8s), dejando nombres
 * propios de películas/series/juegos/anime sin traducir y anteponiendo "Rumor:".
 */
export async function proposeOptions(
  candidates: CandidateArticle[],
  n = 5,
  _shownTitles: string[] = []
): Promise<{ options: ProposedOption[]; geminiError?: string }> {
  const chosen = pickFiveDiverseCandidates(candidates.slice(0, 15), n);
  if (chosen.length === 0) return { options: [] };

  const payload = chosen.map((c, pos) => ({
    pos,
    category: c.item.category as Topic,
    is_rumor: c.isRumor,
    title: c.item.title,
    summary: c.item.summary.slice(0, 240),
  }));

  const prompt = [
    "Eres editor en español latinoamericano de noticias de cine, series, anime, videojuegos, cultura geek y Marvel/DC.",
    "Traduce las siguientes noticias al español latinoamericano SIN cambiar su orden ni omitir ninguna.",
    "REGLAS:",
    "- Deja los nombres oficiales de películas, series, videojuegos y anime en su idioma original.",
    "- Si is_rumor es true, antepón exactamente 'Rumor: ' al titulo_es.",
    "- titulo_es: máx 110 caracteres. resumen_es: 1-2 frases, máx 200 caracteres, SOLO con datos del texto.",
    'Responde ÚNICAMENTE JSON: {"traducciones":[{"pos":0,"titulo_es":"...","resumen_es":"..."}]}',
    "",
    JSON.stringify(payload),
  ].join("\n");

  try {
    const raw = await callGeminiJson<{
      traducciones?: Array<{ pos: number; titulo_es: string; resumen_es: string }>;
    }>(prompt, 0.25, 8000);
    const rows = Array.isArray(raw?.traducciones) ? raw.traducciones : [];
    const byPos = new Map(rows.map((r) => [Number(r.pos), r]));

    const options: ProposedOption[] = chosen.map((c, pos) => {
      const tr = byPos.get(pos);
      let titulo = String(tr?.titulo_es || c.item.title).trim();
      if (c.isRumor && !/^rumor:/i.test(titulo)) {
        titulo = `Rumor: ${titulo}`;
      }
      const resumen = String(tr?.resumen_es || c.item.summary).trim();
      return {
        index: c.origIndex,
        titulo_es: titulo.slice(0, 140),
        resumen_es: resumen.slice(0, 260),
      };
    });

    return { options };
  } catch (err) {
    const lastErr = err instanceof Error ? err.message : String(err);
    console.warn("Gemini proposeOptions fallback determinista:", lastErr);
    return {
      options: chosen.map((c) => ({
        index: c.origIndex,
        titulo_es: (c.isRumor && !/^rumor:/i.test(c.item.title)
          ? `Rumor: ${c.item.title}`
          : c.item.title
        ).slice(0, 140),
        resumen_es: c.item.summary.slice(0, 200),
      })),
      geminiError: lastErr,
    };
  }
}

/**
 * Genera el borrador del post (badge + titular bicolor 1080x1080 + copy + hashtags).
 */
export async function writePostDraft(article: {
  source: string;
  title: string;
  titulo_es?: string | null;
  summary?: string | null;
  resumen_es?: string | null;
}): Promise<GeneratedPostDraft> {
  const prompt = [
    "Eres community manager de una página de noticias de cine, series, anime, videojuegos, Marvel/DC y cultura geek.",
    "Con esta noticia crea el contenido del post. NO inventes datos; si es rumor, dilo.",
    "Devuelve ÚNICAMENTE JSON con estas claves exactas:",
    "- badge: etiqueta corta en español, MAYÚSCULAS (máx 18 caracteres, ej: 'RUMOR DC', 'TRÁILER', 'CINE INDIE', 'SERIES', 'ANIME', 'VIDEOJUEGOS')",
    "- titulo_blanco: primera línea del titular para la imagen, MAYÚSCULAS (2 a 4 palabras)",
    "- titulo_amarillo: segunda línea destacada para la imagen, MAYÚSCULAS (3 a 6 palabras)",
    "- query_imagen: nombre corto en inglés de la película, serie, juego o persona principal para buscar foto en TMDb/IMDb",
    "- post_copy: texto en español para acompañar el post (gancho + resumen en 2-3 líneas + pregunta para comentarios; máx 700 caracteres, sin hashtags aquí)",
    "- hashtags: 4 a 5 hashtags relevantes separados por espacio",
    "",
    `Fuente: ${article.source}`,
    `Título original: ${article.title}`,
    `Título en español: ${article.titulo_es || ""}`,
    `Resumen: ${article.resumen_es || article.summary || ""}`,
  ].join("\n");

  try {
    const raw = await callGeminiJson<Partial<GeneratedPostDraft>>(prompt, 0.5, 12000);
    const clean = (v: unknown) => String(v || "").replace(/\s+/g, " ").trim();
    const badge = clean(raw.badge).toUpperCase().slice(0, 18);
    const tituloBlanco = clean(raw.titulo_blanco).toUpperCase().split(" ").slice(0, 4).join(" ");
    const tituloAmarillo = clean(raw.titulo_amarillo).toUpperCase().split(" ").slice(0, 6).join(" ");
    const postCopy = String(raw.post_copy || "").trim().slice(0, 800);

    if (badge && tituloBlanco && tituloAmarillo && postCopy) {
      return {
        badge,
        titulo_blanco: tituloBlanco,
        titulo_amarillo: tituloAmarillo,
        query_imagen: clean(raw.query_imagen).slice(0, 80),
        post_copy: postCopy,
        hashtags: clean(raw.hashtags).slice(0, 180) || "#Cine #Geek #Estrenos",
      };
    }
  } catch (err) {
    console.warn("Gemini writePostDraft fallback:", err);
  }

  const baseTitle = (article.titulo_es || article.title).toUpperCase().split(/\s+/);
  const blanco = baseTitle.slice(0, 3).join(" ") || "NOTICIA";
  const amarillo = baseTitle.slice(3, 8).join(" ") || "ÚLTIMA HORA";
  const resumen = (article.resumen_es || article.summary || "").slice(0, 360);

  return {
    badge: "NOTICIA",
    titulo_blanco: blanco,
    titulo_amarillo: amarillo,
    query_imagen: "",
    post_copy: `${article.titulo_es || article.title}\n\n${resumen}\n\n¿Qué opinas?`,
    hashtags: "#Cine #Entretenimiento #Geek",
  };
}

/**
 * Genera el resumen diario estructurado en español (15 noticias ya elegidas).
 * Reutiliza title_es/summary_es existentes y traduce solo lo que falte en 1 intento (8s).
 */
export async function generateDailySummary(
  items: Array<{
    title: string;
    title_es?: string | null;
    summary: string;
    summary_es?: string | null;
    url: string;
    source: string;
    category: string;
  }>
): Promise<DailySummaryResult> {
  const compact = items.slice(0, CONFIG.summaryTotal);
  const prompt = [
    "Eres editor de un boletín diario en español sobre cine, series, anime, videojuegos, Marvel/DC y cultura geek.",
    "Usa los title_es/summary_es cuando ya existan; traduce al español latinoamericano los que estén en inglés (dejando títulos de películas/series/juegos/anime en su idioma original).",
    "Devuelve ÚNICAMENTE JSON con:",
    "- content_markdown: resumen ejecutivo en Markdown en español agrupado por secciones ('## Cine', '## Series', '## Anime', '## Videojuegos', '## Marvel y DC', '## Geek').",
    "- highlights_json: arreglo con las noticias recibidas: [{category, title, summary, url, source}] usando category en: cine, series, anime, videojuegos, marvel_dc, geek.",
    "",
    `Noticias:\n${JSON.stringify(compact)}`,
  ].join("\n");

  try {
    const raw = await callGeminiJson<DailySummaryResult>(prompt, 0.3, 8000);
    if (raw?.content_markdown && Array.isArray(raw?.highlights_json)) {
      return raw;
    }
  } catch (err) {
    console.warn("Gemini generateDailySummary fallback determinista:", err);
  }

  const highlights: DailyHighlight[] = compact.map((it) => ({
    category: it.category,
    title: it.title_es || it.title,
    summary: (it.summary_es || it.summary).slice(0, 180),
    url: it.url,
    source: it.source,
  }));

  const md = [
    "# Resumen de Noticias del Día",
    "",
    ...highlights.map((h) => `- **${h.title}** (*${h.source}*): ${h.summary} [Leer más](${h.url})`),
  ].join("\n");

  return { content_markdown: md, highlights_json: highlights };
}
