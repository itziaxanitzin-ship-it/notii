import * as cheerio from "cheerio";

export interface ImageOption {
  source: "news_og" | "tmdb_imdb" | "wikipedia" | "ai_generated" | "user_upload";
  url: string;
  label: string;
}

const HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36",
};

async function fetchOgImage(articleUrl: string): Promise<string | null> {
  if (!articleUrl || articleUrl.includes("news.google.com")) return null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const resp = await fetch(articleUrl, { headers: HEADERS, signal: controller.signal });
    clearTimeout(timer);
    if (!resp.ok) return null;

    const html = await resp.text();
    const $ = cheerio.load(html.slice(0, 200_000));
    const raw =
      $('meta[property="og:image:secure_url"]').attr("content") ||
      $('meta[property="og:image"]').attr("content") ||
      $('meta[name="twitter:image"]').attr("content");
    if (!raw) return null;
    return new URL(raw.trim(), articleUrl).toString();
  } catch {
    return null;
  }
}

async function searchTmdbImages(query: string): Promise<{ urls: string[]; imdbId: string | null }> {
  const apiKey = process.env.TMDB_API_KEY?.trim();
  if (!apiKey || !query) return { urls: [], imdbId: null };

  try {
    const url = new URL("https://api.themoviedb.org/3/search/multi");
    url.searchParams.set("api_key", apiKey);
    url.searchParams.set("query", query);
    url.searchParams.set("language", "en-US");

    const resp = await fetch(url.toString());
    if (!resp.ok) return { urls: [], imdbId: null };
    const data = await resp.json();
    const results = (data.results || []) as Array<{
      id: number;
      media_type?: string;
      backdrop_path?: string;
      poster_path?: string;
      profile_path?: string;
    }>;

    const urls: string[] = [];
    let imdbId: string | null = null;

    for (const item of results.slice(0, 3)) {
      if (item.backdrop_path) urls.push(`https://image.tmdb.org/t/p/w1280${item.backdrop_path}`);
      if (item.poster_path) urls.push(`https://image.tmdb.org/t/p/w1280${item.poster_path}`);
      if (item.profile_path) urls.push(`https://image.tmdb.org/t/p/w1280${item.profile_path}`);

      if (!imdbId && (item.media_type === "movie" || item.media_type === "tv")) {
        try {
          const extResp = await fetch(
            `https://api.themoviedb.org/3/${item.media_type}/${item.id}/external_ids?api_key=${apiKey}`
          );
          if (extResp.ok) {
            const extData = await extResp.json();
            if (extData.imdb_id) imdbId = extData.imdb_id;
          }
        } catch {
          // ignore
        }
      }
    }

    return { urls: Array.from(new Set(urls)).slice(0, 4), imdbId };
  } catch {
    return { urls: [], imdbId: null };
  }
}

async function searchWikipediaImage(query: string): Promise<string | null> {
  if (!query) return null;
  try {
    const url = new URL("https://en.wikipedia.org/w/api.php");
    url.searchParams.set("action", "query");
    url.searchParams.set("format", "json");
    url.searchParams.set("generator", "search");
    url.searchParams.set("gsrsearch", query);
    url.searchParams.set("gsrlimit", "3");
    url.searchParams.set("prop", "pageimages");
    url.searchParams.set("piprop", "thumbnail");
    url.searchParams.set("pithumbsize", "1280");

    const resp = await fetch(url.toString(), {
      headers: { "User-Agent": "NotiiBot/1.0 (uso personal no comercial)" },
    });
    if (!resp.ok) return null;
    const data = await resp.json();
    const pages = Object.values(data?.query?.pages || {}) as Array<{
      index?: number;
      thumbnail?: { source?: string };
    }>;
    pages.sort((a, b) => (a.index ?? 99) - (b.index ?? 99));

    for (const p of pages) {
      const src = p.thumbnail?.source;
      if (src && !/(logo|flag|icon|symbol|\.svg)/i.test(src)) {
        return src;
      }
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Recopila TODAS las opciones de imagen disponibles para que el usuario elija:
 * 1) Noticia original (RSS / og:image)
 * 2) TMDB / IMDb (pósters y stills)
 * 3) Wikipedia
 * 4) Generada con IA (Pollinations free tier)
 */
export async function collectImageOptions(params: {
  articleUrl: string;
  rssImageUrl?: string | null;
  queryImagen: string;
  title: string;
}): Promise<{ options: ImageOption[]; imdbId: string | null }> {
  const [ogImg, tmdbRes, wikiImg] = await Promise.all([
    fetchOgImage(params.articleUrl),
    searchTmdbImages(params.queryImagen || params.title),
    searchWikipediaImage(params.queryImagen || params.title),
  ]);

  const options: ImageOption[] = [];
  const seen = new Set<string>();

  const pushOpt = (source: ImageOption["source"], url: string | null | undefined, label: string) => {
    if (!url || seen.has(url)) return;
    seen.add(url);
    options.push({ source, url, label });
  };

  pushOpt("news_og", ogImg, "Foto de la noticia");
  pushOpt("news_og", params.rssImageUrl, "Foto del feed RSS");
  tmdbRes.urls.forEach((u, idx) =>
    pushOpt("tmdb_imdb", u, idx === 0 ? "TMDB / IMDb (Principal)" : `TMDB / IMDb (#${idx + 1})`)
  );
  pushOpt("wikipedia", wikiImg, "Wikipedia");

  const aiPrompt = encodeURIComponent(
    `cinematic movie still, dramatic lighting, ${params.queryImagen || params.title}, 4k, no text`
  );
  pushOpt(
    "ai_generated",
    `https://image.pollinations.ai/prompt/${aiPrompt}?width=1080&height=1080&nologo=true`,
    "Generada con IA"
  );

  return { options, imdbId: tmdbRes.imdbId };
}
