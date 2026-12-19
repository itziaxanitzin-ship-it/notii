export type Topic =
  | "cine"
  | "series"
  | "anime"
  | "videojuegos"
  | "geek"
  | "marvel_dc";

export type StoryAngle =
  | "taquilla"
  | "produccion_rumor"
  | "casting"
  | "trailer_fecha"
  | "critica"
  | "entrevista"
  | "recomendacion"
  | "general";

export interface KeywordGroup {
  weight: number;
  terms: string[];
}

export const USE_NEW_FILTERS = process.env.USE_NEW_FILTERS !== "false";
export const USE_AI_CLASSIFIER = process.env.USE_AI_CLASSIFIER === "true";

export const AI_CATEGORIES: readonly Topic[] = [
  "cine",
  "series",
  "anime",
  "videojuegos",
  "marvel_dc",
  "geek",
] as const;

export const AI_STORY_KEY_REGEX = /^[a-z0-9]+(-[a-z0-9]+){1,7}$/;

export const CONFIG = {
  quotasCycle: {
    cine: 5,
    series: 4,
    anime: 3,
    videojuegos: 3,
    geek: 3,
    marvel_dc: 3,
  } as Record<Topic, number>,
  minScoreFloor: 7,
  poolPerTopic: 15,
  cycleTotal: 15,
  summaryTotal: 15,
  maxPerSource: 3,
  maxPerStory: 2,
  minDistinctTopicsInOptions: 3,
  maxMarvelInOptions: 2,
  reshowCooldownHours: 6,
  retentionDays: 7,
  recognizedMarvelSources: new Set([
    "Variety Film",
    "The Hollywood Reporter",
    "Deadline",
    "The New York Times (Movies)",
    "IndieWire",
    "The Playlist",
    "TheWrap",
    "Variety TV",
    "TVLine",
    "Vulture",
    "IGN Movies",
    "Espinof",
    "SensaCine",
    "Fotogramas",
  ]),
};

export const QUOTAS_CYCLE = CONFIG.quotasCycle;

export const POSITIVE_KEYWORD_GROUPS: KeywordGroup[] = [
  {
    weight: 3, // Cine independiente, festivales, autor y Letterboxd
    terms: [
      "a24", "neon", "mubi", "blumhouse", "criterion", "sundance", "cannes",
      "venice", "venecia", "berlinale", "tiff", "sxsw", "sitges", "ficm", "morelia",
      "indie", "cine independiente", "ópera prima", "auteur", "palma de oro",
      "oscar", "oscars", "golden globes", "bafta", "goya", "ariel", "obsesión",
      "thriller psicológico", "christopher nolan", "denis villeneuve",
      "guillermo del toro", "robert eggers", "yorgos lanthimos", "celine song",
      "letterboxd", "cuatro favoritas", "four favorites", "top rated",
    ],
  },
  {
    weight: 1, // DC & Marvel
    terms: [
      "dc studios", "dcu", "dc comics", "superman", "batman", "wonder woman",
      "james gunn", "gotham", "arkham", "peacemaker", "supergirl", "lanterns",
      "the flash", "flash", "marvel", "mcu", "ucm", "avengers", "vengadores",
      "doomsday", "secret wars", "spider-man", "x-men", "fantastic four",
      "deadpool", "wolverine", "doctor strange", "thunderbolts", "daredevil",
      "marvel rivals", "marvel snap",
    ],
  },
  {
    weight: 2, // Series y streaming
    terms: [
      "hbo max", "netflix", "apple tv", "disney+", "prime video", "paramount+",
      "renovada", "renewed", "cancelada", "canceled", "nueva temporada",
      "new season", "final season", "showrunner", "emmy", "emmys",
    ],
  },
  {
    weight: 2, // Anime
    terms: [
      "anime", "crunchyroll", "manga adaptation", "studio ghibli", "mappa",
      "toei", "ufotable", "shonen jump",
    ],
  },
  {
    weight: 2, // Videojuegos
    terms: [
      "state of play", "nintendo direct", "game awards", "gta 6",
      "fecha de lanzamiento", "nintendo switch", "switch 2", "playstation",
      "ps5", "xbox",
    ],
  },
  {
    weight: 2, // Fantasía, Sci-Fi y Culto
    terms: [
      "lord of the rings", "el señor de los anillos", "lotr", "rings of power",
      "hunt for gollum", "la caza de gollum", "harry potter", "house of the dragon",
      "juego de tronos", "star wars", "mandalorian", "andor", "ahsoka",
      "dune", "duna", "alien", "predator", "jurassic park", "godzilla",
      "monsterverse", "the last of us", "fallout", "28 years later", "avatar",
    ],
  },
  {
    weight: 2, // Eventos de alto impacto
    terms: [
      "trailer", "tráiler", "teaser", "primer vistazo", "first look",
      "casting confirmado", "joins the cast", "cast as", "se une al reparto",
      "fecha de estreno", "release date", "secuela", "precuela", "reboot",
      "remake", "spin-off", "taquilla", "box office",
      "rumor", "leak", "filtración", "rodaje",
    ],
  },
];

// Exclusiones originales (no tocar)
export const EXCLUDE_KEYWORDS: string[] = [
  "ranked", "best movies", "worst movies", "top 10", "every movie",
  "ending explained", "final explicado", "where to watch", "dónde ver",
  "streaming guide", "quiz", "trivia", "wordle", "connections",
  "funko", "lego", "merch", "merchandise", "action figure",
  "deal", "deals", "discount", "amazon", "prime day", "black friday",
  "oferta", "descuento", "patch notes", "dlc", "xbox game pass",
  "ps plus", "steam sale", "walkthrough", "tier list",
  "nfl", "nba", "mlb",
];

// Exclusiones de música (sin festival lineup ni single)
export const MUSIC_EXCLUDE_KEYWORDS: string[] = [
  "album", "álbum", "tour", "tour dates", "concert", "concierto",
  "grammy", "grammys", "billboard", "setlist", "coachella",
  "lollapalooza", "glastonbury", "primavera sound", "corona capital", "vive latino",
];

// Exclusiones de chisme de famosos
export const GOSSIP_EXCLUDE_KEYWORDS: string[] = [
  "dating", "breakup", "divorce", "wedding", "pregnant", "baby bump",
  "paparazzi", "plastic surgery", "net worth", "red carpet outfit",
  "rumored to be dating", "cuñada", "boda", "embarazada", "noviazgo",
];

const KDRAMA_RX = /\b(k-drama|kdrama|korean drama)\b/i;

const GUIDE_EXPLOIT_FANMADE_RX: RegExp[] = [
  /\bc[oó]mo\s+(conseguir|forzar|desbloquear|obtener)\b/i,
  /\bhow\s+to\s+(get|unlock|force|find|beat)\b/i,
  /\b(exploit|exploits|cheat\s+codes?|trucos)\b/i,
  /\b(what\s+fans\s+can\s+do|fan[- ]made|fan\s+remake|fan\s+remaster)\b/i,
];

function escapeRegex(term: string): string {
  return term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function compileTerms(terms: string[]): RegExp[] {
  return terms.map((t) => new RegExp(`\\b${escapeRegex(t)}\\b`, "i"));
}

const compiledPositive = POSITIVE_KEYWORD_GROUPS.map((g) => ({
  weight: g.weight,
  regexes: compileTerms(g.terms),
}));

const compiledExclude = compileTerms(EXCLUDE_KEYWORDS);
const compiledMusicExclude = compileTerms(MUSIC_EXCLUDE_KEYWORDS);
const compiledGossipExclude = compileTerms(GOSSIP_EXCLUDE_KEYWORDS);

const TOPIC_PATTERNS = {
  anime: compileTerms([
    "anime", "crunchyroll", "manga adaptation", "manga", "studio ghibli",
    "mappa", "toei", "ufotable", "shonen jump", "seiyuu", "isekai",
  ]),
  marvel_dc: compileTerms([
    "marvel", "mcu", "ucm", "avengers", "vengadores", "doomsday", "secret wars",
    "spider-man", "x-men", "fantastic four", "deadpool", "wolverine",
    "doctor strange", "thunderbolts", "daredevil", "marvel rivals", "marvel snap",
    "dcu", "dc studios", "dc comics", "superman", "batman", "wonder woman",
    "james gunn", "gotham", "arkham", "peacemaker", "supergirl", "lanterns",
    "the flash", "flash",
  ]),
  videojuegos: compileTerms([
    "game", "games", "ps5", "ps4", "xbox", "steam", "nintendo switch", "switch 2",
    "state of play", "nintendo direct", "game awards", "gta 6",
    "playstation", "videojuego", "videojuegos", "video game", "video games",
    "esports", "capcom", "fromsoftware", "naughty dog", "ubisoft", "max payne",
    "knights of the old republic", "kotor",
  ]),
  seriesDirect: compileTerms([
    "showrunner", "tv series", "miniserie", "miniseries",
    "emmy", "emmys", "sitcom", "telenovela", "dorama", "episodes", "episodios",
  ]),
  seriesPlatformOrSeason: [
    /\b(hbo max|netflix|apple tv|disney\+|prime video|paramount\+|peacock|hulu)\b/i,
    /\bseason\s+\d+\b/i,
    /\btemporada\s+\d+\b/i,
    /\b(new season|nueva temporada|final season|renovada|renewed)\b/i,
  ],
  seriesTvSignal: compileTerms([
    "serie", "series", "show", "showrunner", "tv",
    "episode", "episodio", "episodes", "episodios", "renovada", "renewed", "spin-off",
  ]),
  seriesSeasonCount: [/\bseason\s+\d+\b/i, /\btemporada\s+\d+\b/i],
  cine: compileTerms([
    "cannes", "sundance", "venice", "venecia", "berlinale", "tiff", "sxsw",
    "sitges", "ficm", "morelia", "a24", "mubi", "criterion", "neon",
    "oscar", "oscars", "golden globes", "bafta", "goya", "ariel",
    "palma de oro", "letterboxd", "box office", "taquilla", "imax",
    "cine", "película", "pelicula", "movie", "movies", "film", "films",
    "director", "estreno en cines", "theaters", "cinema",
    "sequel", "secuela", "precuela", "prequel", "crítica", "review",
    "tráiler", "trailer", "dune", "duna", "star wars", "lord of the rings",
    "el señor de los anillos", "lotr", "harry potter", "avatar",
    "jurassic park", "jurassic world", "godzilla", "oppenheimer",
    "christopher nolan", "denis villeneuve", "scorsese", "tarantino",
  ]),
  geek: compileTerms([
    "comic", "comics", "sci-fi", "cosplay", "invincible",
    "the walking dead", "the boys", "comic-con", "san diego comic-con",
  ]),
};

const SOURCE_CATEGORY_FALLBACK: Record<string, Topic> = {
  games: "videojuegos",
  videojuegos: "videojuegos",
  series: "series",
  anime: "anime",
  general: "cine",
  indie: "cine",
  cine: "cine",
  marvel_dc: "geek",
  geek: "geek",
};

function hasMarvelDcUppercaseToken(text: string): boolean {
  const withoutWashington = text.replace(/\bwashington,?\s+D\.?C\.?\b/gi, "");
  return /\bDC\b/.test(withoutWashington);
}

/**
 * Clasifica por formato (anime, videojuegos, series, cine, geek) con excepción
 * de Marvel/DC (incluyendo sus juegos).
 */
export function detectTopic(
  title: string,
  summary: string,
  fallbackSourceCategory?: string
): Topic {
  const haystack = `${title} ${summary}`;

  if (
    TOPIC_PATTERNS.marvel_dc.some((rx) => rx.test(haystack)) ||
    hasMarvelDcUppercaseToken(haystack)
  ) {
    return "marvel_dc";
  }
  if (TOPIC_PATTERNS.anime.some((rx) => rx.test(haystack))) {
    return "anime";
  }
  if (
    TOPIC_PATTERNS.videojuegos.some((rx) => rx.test(haystack)) ||
    (/\bremake\b/i.test(haystack) &&
      !/\b(movie|film|pel[ií]cula|cinema|theaters|serie|series)\b/i.test(haystack))
  ) {
    return "videojuegos";
  }

  const hasSeriesDirect = TOPIC_PATTERNS.seriesDirect.some((rx) => rx.test(haystack));
  const hasPlatformOrSeason = TOPIC_PATTERNS.seriesPlatformOrSeason.some((rx) => rx.test(haystack));
  const hasTvSignal =
    TOPIC_PATTERNS.seriesTvSignal.some((rx) => rx.test(haystack)) ||
    TOPIC_PATTERNS.seriesSeasonCount.some((rx) => rx.test(haystack));
  const hasOnlyPlatform =
    /\b(hbo max|netflix|apple tv|disney\+|prime video|paramount\+|peacock|hulu)\b/i.test(haystack) &&
    !hasTvSignal;

  if (hasSeriesDirect || (hasPlatformOrSeason && hasTvSignal && !hasOnlyPlatform)) {
    return "series";
  }
  if (TOPIC_PATTERNS.cine.some((rx) => rx.test(haystack))) {
    return "cine";
  }
  if (TOPIC_PATTERNS.geek.some((rx) => rx.test(haystack))) {
    return "geek";
  }

  return SOURCE_CATEGORY_FALLBACK[fallbackSourceCategory || ""] || "geek";
}

export function isRumorArticle(title: string, summary = ""): boolean {
  return /\b(allegedly|reportedly|rumor|según|supuestamente)\b/i.test(`${title} ${summary}`);
}

export function isIndieContent(title: string, summary = ""): boolean {
  const haystack = `${title} ${summary}`;
  return compiledPositive[0].regexes.some((rx) => rx.test(haystack));
}

export function isExcludedArticle(title: string, summary: string): boolean {
  const haystack = `${title} ${summary}`;

  if (KDRAMA_RX.test(haystack)) return true;

  if (GUIDE_EXPLOIT_FANMADE_RX.some((rx) => rx.test(haystack))) {
    return true;
  }

  if (compiledMusicExclude.some((rx) => rx.test(haystack))) {
    const isMusicException =
      /\b(pel[ií]cula|movie|film|serie|series|soundtrack|score|trailer|tr[aá]iler|casting|reparto)\b/i.test(
        title
      );
    if (!isMusicException) return true;
  }

  if (compiledGossipExclude.some((rx) => rx.test(haystack))) {
    const isWorkException =
      /\b(pel[ií]cula|movie|film|serie|series|casting|reparto|trailer|tr[aá]iler)\b/i.test(
        title
      );
    if (!isWorkException) return true;
  }

  if (compiledExclude.some((rx) => rx.test(haystack))) {
    return !/\b(trailer|tr[aá]iler|casting|reparto|oficial)\b/i.test(title);
  }

  return false;
}

const FRANCHISE_STORY_KEYS: Array<{ key: string; rx: RegExp }> = [
  { key: "avengers-doomsday", rx: /\b(avengers:\s*doomsday|vengadores:\s*doomsday|doomsday)\b/i },
  { key: "avengers-secret-wars", rx: /\bsecret wars\b/i },
  { key: "dune", rx: /\b(dune|duna)\b/i },
  { key: "the-flash", rx: /\bthe flash\b|\bflash\b.*\b(costume|traje|dc)\b/i },
  { key: "spider-man", rx: /\bspider-man\b/i },
  { key: "batman", rx: /\bbatman\b/i },
  { key: "superman", rx: /\bsuperman\b/i },
  { key: "wonder-woman", rx: /\bwonder woman\b/i },
  { key: "beef", rx: /\bbeef\b.*\b(season|temporada)\b/i },
  { key: "zelda", rx: /\bzelda\b/i },
  { key: "nintendo-switch-2", rx: /\b(nintendo\s+)?switch\s*2\b/i },
  { key: "gta-6", rx: /\bgta\s*(6|vi)\b/i },
  { key: "lord-of-the-rings", rx: /\b(lord of the rings|el señor de los anillos|lotr|rings of power)\b/i },
  { key: "star-wars", rx: /\b(star wars|mandalorian|andor|ahsoka|knights of the old republic|kotor)\b/i },
  { key: "one-piece", rx: /\bone piece\b/i },
  { key: "yellowstone", rx: /\byellowstone\b/i },
  { key: "harry-potter", rx: /\b(harry potter|hogwarts)\b/i },
  { key: "stranger-things", rx: /\bstranger things\b/i },
  { key: "last-of-us", rx: /\bthe last of us\b/i },
  { key: "house-of-the-dragon", rx: /\bhouse of the dragon\b/i },
  { key: "avatar", rx: /\bavatar\b/i },
  { key: "invincible", rx: /\binvincible\b/i },
  { key: "the-boys", rx: /\bthe boys\b/i },
];

/**
 * Extrae todas las claves de historia presentes (franquicias/nombres bilingües
 * y títulos entre comillas). Una nota con varias claves consume todas.
 */
export function extractStoryKeys(title: string, summary = ""): string[] {
  const haystack = `${title} ${summary}`;
  const keys = new Set<string>();

  for (const { key, rx } of FRANCHISE_STORY_KEYS) {
    if (rx.test(haystack)) keys.add(key);
  }

  const quoted = title.match(/[‘'“"]([^’'”"]{3,45})[’'”"]/g) || [];
  for (const q of quoted) {
    const norm = q
      .replace(/^[‘'“"]|[’'”"]$/g, "")
      .toLowerCase()
      .replace(/[^a-záéíóúñü0-9]+/gi, "-")
      .replace(/^-|-$/g, "");
    if (norm.length >= 4 && !keys.has(norm)) {
      keys.add(`title:${norm}`);
    }
  }

  return Array.from(keys);
}

export function detectStoryKey(title: string, summary = ""): string | null {
  return extractStoryKeys(title, summary)[0] || null;
}

export function detectStoryAngle(title: string, summary = ""): StoryAngle {
  const haystack = `${title} ${summary}`;
  if (/\b(binge|perfect|best\s+.*\s+to watch|to watch this weekend)\b/i.test(title)) {
    return "recomendacion";
  }
  if (/\b(taquilla|box office|previews|opening weekend|recauda)\b/i.test(haystack)) {
    return "taquilla";
  }
  if (/\b(casting|cast as|joins the cast|reparto|fichaje)\b/i.test(haystack)) {
    return "casting";
  }
  if (/\b(trailer|tr[aá]iler|teaser|fecha de estreno|release date|first look|primer vistazo|nuevo traje|new costume)\b/i.test(haystack)) {
    return "trailer_fecha";
  }
  if (/\b(cr[ií]tica|review)\b/i.test(haystack)) {
    return "critica";
  }
  if (/\b(interview|entrevista|talks|pitched|defends|says)\b/i.test(haystack)) {
    return "entrevista";
  }
  if (isRumorArticle(title, summary) || /\b(shut down|rewrites|production|rodaje)\b/i.test(haystack)) {
    return "produccion_rumor";
  }
  return "general";
}

const MARVEL_CONFIRMED_EVENT_RX =
  /\b(trailer|tr[aá]iler|teaser|casting confirmado|joins the cast|cast as|se une al reparto|fecha de estreno|release date|cancelad[oa]|cancelaci[oó]n|canceled|cancelled|cambio de director|new director|hired to direct|showrunner|replaces)\b/i;

const MARVEL_REVEAL_RX =
  /\b(first look|primer vistazo|reveals?|nuevo traje|new costume)\b/i;

const MARVEL_BOX_OFFICE_TERM_RX = /\b(taquilla|box office|previews|opening weekend)\b/i;
const MARVEL_BOX_OFFICE_ACHIEVEMENT_RX =
  /\b(record|r[eé]cord|hace historia|biggest opening|demolished|recauda)\b/i;
const MARVEL_BOX_OFFICE_FORECAST_RX = /\b(prediction|projection|forecast)\b/i;

export function getStoryEventRank(title: string, summary = ""): number {
  const haystack = `${title} ${summary}`;
  const isBoxOfficeRecord =
    MARVEL_BOX_OFFICE_TERM_RX.test(haystack) &&
    MARVEL_BOX_OFFICE_ACHIEVEMENT_RX.test(haystack) &&
    !MARVEL_BOX_OFFICE_FORECAST_RX.test(haystack);

  if (MARVEL_CONFIRMED_EVENT_RX.test(haystack) || isBoxOfficeRecord) return 4;
  if (MARVEL_REVEAL_RX.test(haystack)) return 3;
  if (isRumorArticle(title, summary)) return 1;
  return 2;
}

/**
 * Marvel/DC pasa solo si es evento confirmado, rumor de fuente reconocida
 * o cobertura de 2+ fuentes distintas.
 */
export function isImportantMarvelDc(
  title: string,
  summary: string,
  sourceCount = 1,
  sourceName = ""
): boolean {
  const haystack = `${title} ${summary}`;
  const isBoxOfficeRecord =
    MARVEL_BOX_OFFICE_TERM_RX.test(haystack) &&
    MARVEL_BOX_OFFICE_ACHIEVEMENT_RX.test(haystack) &&
    !MARVEL_BOX_OFFICE_FORECAST_RX.test(haystack);

  if (MARVEL_CONFIRMED_EVENT_RX.test(haystack)) return true;
  if (isBoxOfficeRecord) return true;
  if (MARVEL_REVEAL_RX.test(haystack)) return true;
  if (sourceCount >= 2 && !MARVEL_BOX_OFFICE_FORECAST_RX.test(haystack)) return true;
  if (
    isRumorArticle(title, summary) &&
    CONFIG.recognizedMarvelSources.has(sourceName)
  ) {
    return true;
  }
  return false;
}

const SOFT_PENALTY_RX = [
  /\b\d+\s+(things|reasons|ways|best)\b/i,
  /\b(binge|needs to|free|claim|giveaway|obscure|actually|reaction|fans react|and more)\b/i,
  /\b(explained|full story|recap|everything you need to know)\b/i,
  /\b(masterpiece|one of the best|underrated|obra maestra|infravalorad[oa])\b/i,
  /\$\d+|now available for/i,
];

const COLLECTIBLE_PENALTY_RX = /\b(action figures?|collectibles?|merch)\b/i;

/**
 * Calcula score base sumando cada grupo una vez, normalizado por volumen de fuente
 * y aplicando penalizaciones suaves (-2 por relleno, -3 por coleccionables).
 */
export function scoreArticle(
  title: string,
  summary: string,
  feedWeight: number,
  publishedAt: Date | null,
  nowMs = Date.now(),
  sourceVolume = 1
): number {
  const haystack = `${title} ${summary}`;
  let score = Math.round((feedWeight * 4) / (1 + Math.log2(Math.max(1, sourceVolume))));

  for (const group of compiledPositive) {
    if (group.regexes.some((rx) => rx.test(haystack))) {
      score += group.weight;
    }
  }

  for (const rx of SOFT_PENALTY_RX) {
    if (rx.test(haystack)) {
      score -= 2;
    }
  }

  if (COLLECTIBLE_PENALTY_RX.test(haystack)) {
    score -= 3;
  }

  if (publishedAt) {
    const ageHours = (nowMs - publishedAt.getTime()) / 3_600_000;
    if (ageHours <= 1) score += 5;
    else if (ageHours <= 3) score += 3;
    else if (ageHours <= 6) score += 1;
  }

  return score;
}

/**
 * Toma las mejores N noticias por tema y asigna normalized_score (percentil 0-10)
 * dentro de cada tema.
 */
export function pickTopPerTopicAndNormalize<
  T extends { category?: string; topic?: Topic; relevance_score: number },
>(items: T[], perTopic = CONFIG.poolPerTopic): Array<T & { normalized_score: number }> {
  const byTopic = new Map<string, T[]>();
  for (const item of items) {
    const t = item.topic || item.category || "cine";
    const list = byTopic.get(t) || [];
    list.push(item);
    byTopic.set(t, list);
  }

  const out: Array<T & { normalized_score: number }> = [];
  for (const list of byTopic.values()) {
    const top = [...list]
      .sort((a, b) => b.relevance_score - a.relevance_score)
      .slice(0, perTopic);
    const n = top.length;
    top.forEach((item, idx) => {
      const pct = n <= 1 ? 10 : Math.round(10 - (idx * 10) / Math.max(4, n));
      out.push({ ...item, normalized_score: pct });
    });
  }

  return out.sort((a, b) => b.normalized_score - a.normalized_score || b.relevance_score - a.relevance_score);
}

/**
 * Resuelve colisiones de (storyKey, angle) dejando el mejor evento y luego mayor sourceCount.
 */
export function dedupeByStoryAndAngle<
  T extends {
    title: string;
    summary?: string | null;
    relevance_score: number;
    sourceCount?: number;
  },
>(items: T[]): T[] {
  const bestByKeyAngle = new Map<string, T>();
  const result: T[] = [];

  const isBetter = (a: T, b: T): boolean => {
    const rankA = getStoryEventRank(a.title, a.summary || "");
    const rankB = getStoryEventRank(b.title, b.summary || "");
    if (rankA !== rankB) return rankA > rankB;
    const srcA = a.sourceCount ?? 1;
    const srcB = b.sourceCount ?? 1;
    if (srcA !== srcB) return srcA > srcB;
    return a.relevance_score > b.relevance_score;
  };

  for (const item of items) {
    const primaryKey = detectStoryKey(item.title, item.summary || "");
    if (!primaryKey) {
      result.push(item);
      continue;
    }
    const angle = detectStoryAngle(item.title, item.summary || "");
    const composite = `${primaryKey}::${angle}`;
    const existing = bestByKeyAngle.get(composite);
    if (!existing || isBetter(item, existing)) {
      bestByKeyAngle.set(composite, item);
    }
  }

  return [...result, ...bestByKeyAngle.values()].sort(
    (a, b) => b.relevance_score - a.relevance_score
  );
}

/**
 * Selección del ciclo (15):
 * - Mínimo 1 por tema sin piso de score (reservando cupo indie en cine)
 * - Relleno con piso 7 (percentil normalizado 0-10), máx 3 por fuente,
 *   máx 2 por historia (ángulos distintos)
 * - 3ª pasada relajando topes excepto marvel_dc.
 */
export function pickBalanced<
  T extends {
    title?: string;
    summary?: string | null;
    source_name?: string;
    category?: string;
    topic?: Topic;
    relevance_score: number;
    normalized_score?: number;
  },
>(
  items: T[],
  total = CONFIG.cycleTotal,
  quotas: Record<Topic, number> = CONFIG.quotasCycle,
  minScore = CONFIG.minScoreFloor
): T[] {
  const getEffectiveScore = (it: T) => it.normalized_score ?? it.relevance_score;
  const sorted = [...items].sort(
    (a, b) => getEffectiveScore(b) - getEffectiveScore(a) || b.relevance_score - a.relevance_score
  );

  const getTopic = (item: T): Topic => {
    const raw = item.topic || (item.category as Topic | undefined);
    if (raw && raw in quotas) return raw;
    return SOURCE_CATEGORY_FALLBACK[item.category || ""] || "cine";
  };

  const byTopic: Partial<Record<Topic, T[]>> = {};
  for (const item of sorted) {
    const t = getTopic(item);
    if (!byTopic[t]) byTopic[t] = [];
    byTopic[t]!.push(item);
  }

  const picked: T[] = [];
  const pickedSet = new Set<T>();
  const counts: Record<Topic, number> = {
    cine: 0,
    series: 0,
    anime: 0,
    videojuegos: 0,
    geek: 0,
    marvel_dc: 0,
  };
  const sourceCounts: Record<string, number> = {};
  const storyAngles = new Map<string, Set<StoryAngle>>();
  let recomendacionCount = 0;

  const tryPick = (item: T, topic: Topic, enforceFloor: boolean): boolean => {
    if (picked.length >= total || pickedSet.has(item)) return false;
    if (enforceFloor && (getEffectiveScore(item) < minScore || item.relevance_score < 4)) {
      return false;
    }

    const src = item.source_name || "";
    if (src && (sourceCounts[src] ?? 0) >= CONFIG.maxPerSource) return false;

    const angle = detectStoryAngle(item.title || "", item.summary || "");
    if (angle === "recomendacion" && recomendacionCount >= 1) return false;

    const keys = extractStoryKeys(item.title || "", item.summary || "");
    for (const k of keys) {
      const existingAngles = storyAngles.get(k);
      if (existingAngles) {
        if (existingAngles.size >= CONFIG.maxPerStory) return false;
        if (existingAngles.has(angle)) return false;
      }
    }

    for (const k of keys) {
      if (!storyAngles.has(k)) storyAngles.set(k, new Set());
      storyAngles.get(k)!.add(angle);
    }
    if (angle === "recomendacion") recomendacionCount += 1;
    if (src) sourceCounts[src] = (sourceCounts[src] ?? 0) + 1;
    picked.push(item);
    pickedSet.add(item);
    counts[topic] += 1;
    return true;
  };

  // 0ª pasada: cupo mínimo indie/festivales/autor dentro de cine (sin piso)
  for (const item of byTopic.cine || []) {
    if (isIndieContent(item.title || "", item.summary || "") && tryPick(item, "cine", false)) {
      break;
    }
  }

  // 1ª pasada: mínimo 1 por tema SIN piso de score
  for (const topicKey of Object.keys(quotas) as Topic[]) {
    if (picked.length >= total || counts[topicKey] >= 1) continue;
    for (const item of byTopic[topicKey] || []) {
      if (tryPick(item, topicKey, false)) break;
    }
  }

  // 2ª pasada: relleno con piso 7 respetando topes por tema
  for (const item of sorted) {
    if (picked.length >= total) break;
    const t = getTopic(item);
    if (counts[t] >= quotas[t]) continue;
    tryPick(item, t, true);
  }

  // 3ª pasada: relajar topes excepto marvel_dc (con piso 7)
  if (picked.length < total) {
    for (const item of sorted) {
      if (picked.length >= total) break;
      const t = getTopic(item);
      if (t === "marvel_dc" && counts.marvel_dc >= quotas.marvel_dc) continue;
      tryPick(item, t, true);
    }
  }

  return picked;
}

export function rescoreNewsRows<
  T extends {
    title: string;
    summary?: string | null;
    source_name?: string;
    category: string;
    published_at?: string | null;
    fetched_at?: string | null;
    relevance_score: number;
  },
>(rows: T[], weightBySource: Map<string, number>, nowMs = Date.now()): T[] {
  const volumeBySource: Record<string, number> = {};
  for (const r of rows) {
    const src = r.source_name || "";
    volumeBySource[src] = (volumeBySource[src] || 0) + 1;
  }

  return rows.map((r) => {
    const src = r.source_name || "";
    const feedWeight = weightBySource.get(src) ?? 2;
    const pubStr = r.published_at || r.fetched_at;
    const pubDate = pubStr ? new Date(pubStr) : null;
    const validPub = pubDate && !Number.isNaN(pubDate.getTime()) ? pubDate : null;
    const topic = USE_NEW_FILTERS
      ? detectTopic(r.title, r.summary || "", r.category)
      : r.category;

    return {
      ...r,
      category: topic,
      relevance_score: scoreArticle(
        r.title,
        r.summary || "",
        feedWeight,
        validPub,
        nowMs,
        volumeBySource[src] || 1
      ),
    };
  });
}

/**
 * Selecciona hasta 15 noticias para el resumen diario en orden:
 * (a) publicadas (used_for_post=true) siempre entran sin topes ni piso;
 * (b) propuestas por el sistema (last_shown_at != null) con pickBalanced;
 * (c) relleno con lo mejor de las últimas 24h usando reglas del ciclo.
 */
export function selectSummaryNewsFromDb<
  T extends {
    id?: string;
    title: string;
    summary?: string | null;
    source_name?: string;
    category: string;
    relevance_score: number;
    source_count?: number;
    used_for_post?: boolean;
    last_shown_at?: string | null;
  },
>(rows: T[], total = CONFIG.summaryTotal): T[] {
  const published = rows
    .filter((r) => r.used_for_post)
    .sort((a, b) => b.relevance_score - a.relevance_score);

  if (published.length >= total) {
    return published.slice(0, total);
  }

  const picked: T[] = [...published];
  const usedIds = new Set(picked.map((r) => r.id || r.title));

  const filterImportant = (list: T[]) =>
    list.filter((r) => {
      if (usedIds.has(r.id || r.title)) return false;
      const topic = detectTopic(r.title, r.summary || "", r.category);
      if (topic === "marvel_dc") {
        return isImportantMarvelDc(r.title, r.summary || "", r.source_count ?? 1, r.source_name || "");
      }
      return true;
    });

  // (b) Propuestas por el sistema y no publicadas
  const proposedRaw = filterImportant(
    rows.filter((r) => !r.used_for_post && Boolean(r.last_shown_at))
  );
  if (proposedRaw.length > 0 && picked.length < total) {
    const normProposed = pickTopPerTopicAndNormalize(proposedRaw, CONFIG.poolPerTopic);
    const chosenProposed = pickBalanced(
      normProposed,
      total - picked.length,
      CONFIG.quotasCycle,
      5
    );
    for (const item of chosenProposed) {
      picked.push(item);
      usedIds.add(item.id || item.title);
    }
  }

  // (c) Relleno con lo más importante de las últimas 24h
  if (picked.length < total) {
    const restRaw = dedupeByStoryAndAngle(
      filterImportant(rows.filter((r) => !r.used_for_post))
    );
    const normRest = pickTopPerTopicAndNormalize(restRaw, CONFIG.poolPerTopic);
    const fill = pickBalanced(
      normRest,
      total - picked.length,
      CONFIG.quotasCycle,
      5
    );
    for (const item of fill) {
      picked.push(item);
      usedIds.add(item.id || item.title);
    }
  }

  return picked.slice(0, total);
}

export function cleanTrackingUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl.trim());
    for (const key of Array.from(u.searchParams.keys())) {
      if (key.startsWith("utm_") || key === "fbclid" || key === "gclid") {
        u.searchParams.delete(key);
      }
    }
    return u.toString();
  } catch {
    return rawUrl.trim();
  }
}

export function normalizeWords(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-záéíóúñü0-9\s]/gi, " ")
      .split(/\s+/)
      .filter((w) => w.length > 3)
  );
}

export function isSimilarTitle(a: string, b: string, threshold = 0.55): boolean {
  const wa = normalizeWords(a);
  const wb = normalizeWords(b);
  if (wa.size === 0 || wb.size === 0) return false;
  let common = 0;
  for (const w of wa) {
    if (wb.has(w)) common += 1;
  }
  const ratio = common / Math.min(wa.size, wb.size);
  return ratio >= threshold;
}

export interface AiClassifiableRow {
  id?: string;
  title: string;
  summary?: string | null;
  snippet?: string | null;
  source_name?: string;
  category: string;
  relevance_score: number;
  source_count?: number;
  published_at?: string | null;
  fetched_at?: string | null;
  used_for_post?: boolean;
  last_shown_at?: string | null;
  ai_category?: string | null;
  ai_editorial_score?: number | null;
  ai_is_filler?: boolean | null;
  ai_story_key?: string | null;
  ai_classified_at?: string | null;
  ai_attempts?: number | null;
}

export function computeAiFinalScore(
  editorialScore: number,
  totalSourceCount: number,
  publishedAtStr?: string | null,
  nowMs = Date.now()
): number {
  const sourceBonus = Math.min(
    4,
    Math.round(1.5 * Math.log2(Math.max(1, totalSourceCount)))
  );
  let freshnessBonus = 0;
  if (publishedAtStr) {
    const pubMs = new Date(publishedAtStr).getTime();
    if (!Number.isNaN(pubMs)) {
      const ageHours = (nowMs - pubMs) / 3_600_000;
      if (ageHours <= 2) freshnessBonus = 1.5;
      else if (ageHours <= 6) freshnessBonus = 0.5;
    }
  }
  return editorialScore + sourceBonus + freshnessBonus;
}

export function getAiCoverageStats(
  rows: Array<{ title: string; summary?: string | null; ai_classified_at?: string | null }>
): { eligible: number; classified: number; ratio: number } {
  let eligible = 0;
  let classified = 0;
  for (const r of rows) {
    if (isExcludedArticle(r.title, r.summary || "")) continue;
    eligible += 1;
    if (r.ai_classified_at) classified += 1;
  }
  return {
    eligible,
    classified,
    ratio: eligible > 0 ? classified / eligible : 0,
  };
}

export function groupByAiStoryKey<T extends AiClassifiableRow>(
  rows: T[],
  weightBySource: Map<string, number>,
  nowMs = Date.now()
): Array<T & { aiFinalScore: number; totalSourceCount: number; topic: Topic }> {
  interface Group {
    key: string | null;
    items: T[];
  }
  const byKey = new Map<string, Group>();
  const unkeyedGroups: Group[] = [];

  for (const row of rows) {
    const key = row.ai_story_key?.trim() || null;
    if (key) {
      const existing = byKey.get(key);
      if (existing) {
        existing.items.push(row);
      } else {
        byKey.set(key, { key, items: [row] });
      }
      continue;
    }

    const matched = unkeyedGroups.find((g) =>
      g.items.some((it) => isSimilarTitle(it.title, row.title))
    );
    if (matched) {
      matched.items.push(row);
    } else {
      unkeyedGroups.push({ key: null, items: [row] });
    }
  }

  const allGroups = [...byKey.values(), ...unkeyedGroups];
  const representatives: Array<
    T & { aiFinalScore: number; totalSourceCount: number; topic: Topic }
  > = [];

  for (const group of allGroups) {
    let totalSourceCount = 0;
    let best = group.items[0];
    let bestWeight = weightBySource.get(best.source_name || "") ?? 2;

    for (const item of group.items) {
      const sc = Math.max(1, item.source_count ?? 1);
      totalSourceCount += sc;

      const w = weightBySource.get(item.source_name || "") ?? 2;
      const bestSc = Math.max(1, best.source_count ?? 1);
      const itemEd = item.ai_editorial_score ?? 0;
      const bestEd = best.ai_editorial_score ?? 0;
      const itemPub = new Date(item.published_at || item.fetched_at || 0).getTime();
      const bestPub = new Date(best.published_at || best.fetched_at || 0).getTime();

      if (
        sc > bestSc ||
        (sc === bestSc && w > bestWeight) ||
        (sc === bestSc && w === bestWeight && itemEd > bestEd) ||
        (sc === bestSc && w === bestWeight && itemEd === bestEd && itemPub > bestPub)
      ) {
        best = item;
        bestWeight = w;
      }
    }

    const topic = (
      AI_CATEGORIES.includes(best.ai_category as Topic)
        ? best.ai_category
        : detectTopic(best.title, best.summary || "", best.category)
    ) as Topic;
    const editorialScore = best.ai_editorial_score ?? 5;
    const aiFinalScore = computeAiFinalScore(
      editorialScore,
      totalSourceCount,
      best.published_at || best.fetched_at,
      nowMs
    );

    representatives.push({
      ...best,
      category: topic,
      topic,
      source_count: totalSourceCount,
      totalSourceCount,
      aiFinalScore,
      relevance_score: Math.round(aiFinalScore),
    });
  }

  return representatives.sort(
    (a, b) =>
      b.aiFinalScore - a.aiFinalScore ||
      (b.ai_editorial_score ?? 0) - (a.ai_editorial_score ?? 0) ||
      b.totalSourceCount - a.totalSourceCount
  );
}

export function pickBalancedAi<
  T extends AiClassifiableRow & {
    aiFinalScore: number;
    totalSourceCount: number;
    topic?: Topic;
  },
>(
  items: T[],
  total = CONFIG.cycleTotal,
  quotas: Record<Topic, number> = CONFIG.quotasCycle
): T[] {
  const sorted = [...items].sort(
    (a, b) =>
      b.aiFinalScore - a.aiFinalScore ||
      (b.ai_editorial_score ?? 0) - (a.ai_editorial_score ?? 0) ||
      b.totalSourceCount - a.totalSourceCount
  );

  const getTopic = (item: T): Topic => {
    const raw = (item.ai_category || item.topic || item.category) as Topic | undefined;
    if (raw && raw in quotas) return raw;
    return SOURCE_CATEGORY_FALLBACK[item.category || ""] || "cine";
  };

  const byTopic: Partial<Record<Topic, T[]>> = {};
  for (const item of sorted) {
    const t = getTopic(item);
    if (!byTopic[t]) byTopic[t] = [];
    byTopic[t]!.push(item);
  }

  const picked: T[] = [];
  const pickedSet = new Set<T>();
  const counts: Record<Topic, number> = {
    cine: 0,
    series: 0,
    anime: 0,
    videojuegos: 0,
    geek: 0,
    marvel_dc: 0,
  };
  const sourceCounts: Record<string, number> = {};
  const storyAngles = new Map<string, Set<StoryAngle>>();
  let recomendacionCount = 0;

  const passesFloor = (item: T, topic: Topic, minFinalScore: number): boolean => {
    const edScore = item.ai_editorial_score ?? 0;
    if (topic === "marvel_dc" && edScore < 7) return false;
    if (item.aiFinalScore >= minFinalScore) return true;
    // Exención de piso >= 7 solo si tiene >= 3 fuentes, no es filler y editorial >= 6
    if (
      minFinalScore >= 7 &&
      item.totalSourceCount >= 3 &&
      !item.ai_is_filler &&
      edScore >= 6
    ) {
      return true;
    }
    return false;
  };

  const tryPick = (item: T, topic: Topic, minFinalScore: number): boolean => {
    if (picked.length >= total || pickedSet.has(item)) return false;
    if (!passesFloor(item, topic, minFinalScore)) return false;

    const src = item.source_name || "";
    if (src && (sourceCounts[src] ?? 0) >= CONFIG.maxPerSource) return false;

    const angle = detectStoryAngle(item.title || "", item.summary || "");
    if (angle === "recomendacion" && recomendacionCount >= 1) return false;

    const keys = item.ai_story_key
      ? [item.ai_story_key]
      : extractStoryKeys(item.title || "", item.summary || "");

    for (const k of keys) {
      const existingAngles = storyAngles.get(k);
      if (existingAngles) {
        if (existingAngles.size >= CONFIG.maxPerStory) return false;
        if (existingAngles.has(angle)) return false;
      }
    }

    for (const k of keys) {
      if (!storyAngles.has(k)) storyAngles.set(k, new Set());
      storyAngles.get(k)!.add(angle);
    }
    if (angle === "recomendacion") recomendacionCount += 1;
    if (src) sourceCounts[src] = (sourceCounts[src] ?? 0) + 1;
    picked.push(item);
    pickedSet.add(item);
    counts[topic] += 1;
    return true;
  };

  // 0ª pasada: cupo indie/festivales/autor dentro de cine (piso 6)
  for (const item of byTopic.cine || []) {
    if (isIndieContent(item.title || "", item.summary || "") && tryPick(item, "cine", 6)) {
      break;
    }
  }

  // 1ª pasada: mínimo 1 por tema solo si el mejor candidato llega a aiFinalScore >= 6
  for (const topicKey of Object.keys(quotas) as Topic[]) {
    if (picked.length >= total || counts[topicKey] >= 1) continue;
    for (const item of byTopic[topicKey] || []) {
      if (tryPick(item, topicKey, 6)) break;
    }
  }

  // 2ª pasada: relleno respetando topes por tema con piso aiFinalScore >= 7 (o exención)
  for (const item of sorted) {
    if (picked.length >= total) break;
    const t = getTopic(item);
    if (counts[t] >= quotas[t]) continue;
    tryPick(item, t, 7);
  }

  // 3ª pasada: relajar topes excepto marvel_dc (con piso aiFinalScore >= 7)
  if (picked.length < total) {
    for (const item of sorted) {
      if (picked.length >= total) break;
      const t = getTopic(item);
      if (t === "marvel_dc" && counts.marvel_dc >= quotas.marvel_dc) continue;
      tryPick(item, t, 7);
    }
  }

  return picked;
}

export function selectSummaryNewsAi<T extends AiClassifiableRow>(
  rows: T[],
  weightBySource: Map<string, number>,
  total = CONFIG.summaryTotal,
  nowMs = Date.now()
): T[] {
  const published = rows
    .filter((r) => r.used_for_post)
    .sort((a, b) => (b.ai_editorial_score ?? b.relevance_score) - (a.ai_editorial_score ?? a.relevance_score));

  if (published.length >= total) {
    return published.slice(0, total);
  }

  const picked: T[] = [...published];
  const usedIds = new Set(picked.map((r) => r.id || r.title));

  const mainPoolRaw = rows.filter((r) => {
    if (r.used_for_post || usedIds.has(r.id || r.title)) return false;
    if (!r.ai_classified_at || r.ai_is_filler) return false;
    if (r.ai_category === "marvel_dc" && (r.ai_editorial_score ?? 0) < 7) return false;
    return !isExcludedArticle(r.title, r.summary || "");
  });

  // (b) Propuestas por el sistema en el pool principal
  const proposedMain = groupByAiStoryKey(
    mainPoolRaw.filter((r) => Boolean(r.last_shown_at)),
    weightBySource,
    nowMs
  );
  if (proposedMain.length > 0 && picked.length < total) {
    const chosen = pickBalancedAi(proposedMain, total - picked.length, CONFIG.quotasCycle);
    for (const item of chosen) {
      picked.push(item);
      usedIds.add(item.id || item.title);
    }
  }

  // (c) Relleno con pool principal restante
  if (picked.length < total) {
    const restMain = groupByAiStoryKey(
      mainPoolRaw.filter((r) => !usedIds.has(r.id || r.title)),
      weightBySource,
      nowMs
    );
    const fill = pickBalancedAi(restMain, total - picked.length, CONFIG.quotasCycle);
    for (const item of fill) {
      picked.push(item);
      usedIds.add(item.id || item.title);
    }
  }

  // (d) Pool de respaldo (solo ai_classified_at IS NULL, con isImportantMarvelDc para marvel_dc)
  if (picked.length < total) {
    const backfillRaw = rows.filter((r) => {
      if (r.used_for_post || usedIds.has(r.id || r.title)) return false;
      if (r.ai_classified_at) return false;
      if (isExcludedArticle(r.title, r.summary || "")) return false;
      const topic = detectTopic(r.title, r.summary || "", r.category);
      if (topic === "marvel_dc") {
        return isImportantMarvelDc(r.title, r.summary || "", r.source_count ?? 1, r.source_name || "");
      }
      return true;
    });
    if (backfillRaw.length > 0) {
      const deduped = dedupeByStoryAndAngle(backfillRaw);
      const norm = pickTopPerTopicAndNormalize(deduped, CONFIG.poolPerTopic);
      const backfill = pickBalanced(norm, total - picked.length, CONFIG.quotasCycle, 5);
      for (const item of backfill) {
        picked.push(item);
        usedIds.add(item.id || item.title);
      }
    }
  }

  return picked.slice(0, total);
}
