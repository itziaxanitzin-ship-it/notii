export interface KeywordGroup {
  weight: number;
  terms: string[];
}

export const POSITIVE_KEYWORD_GROUPS: KeywordGroup[] = [
  {
    weight: 3, // Cine independiente, festivales y autor
    terms: [
      "a24", "neon", "mubi", "blumhouse", "criterion", "sundance", "cannes",
      "venice", "venecia", "berlinale", "tiff", "sxsw", "sitges", "ficm", "morelia",
      "indie", "cine independiente", "ópera prima", "auteur", "palma de oro",
      "oscar", "oscars", "golden globes", "bafta", "goya", "ariel", "obsesión",
      "thriller psicológico", "christopher nolan", "denis villeneuve",
      "guillermo del toro", "robert eggers", "yorgos lanthimos", "celine song",
    ],
  },
  {
    weight: 2, // DC & Marvel
    terms: [
      "dc studios", "dcu", "superman", "batman", "wonder woman", "james gunn",
      "gotham", "arkham", "peacemaker", "supergirl", "lanterns",
      "marvel", "mcu", "ucm", "avengers", "vengadores", "doomsday", "secret wars",
      "spider-man", "x-men", "fantastic four", "deadpool", "wolverine",
      "doctor strange", "thunderbolts", "daredevil",
    ],
  },
  {
    weight: 2, // Fantasía, Sci-Fi y Culto
    terms: [
      "lord of the rings", "el señor de los anillos", "lotr", "rings of power",
      "hunt for gollum", "la caza de gollum", "harry potter", "house of the dragon",
      "juego de tronos", "star wars", "mandalorian", "andor", "ahsoka",
      "dune", "alien", "predator", "jurassic park", "godzilla", "monsterverse",
      "the last of us", "fallout", "28 years later", "avatar",
    ],
  },
  {
    weight: 2, // Eventos de alto impacto
    terms: [
      "trailer", "tráiler", "teaser", "primer vistazo", "first look",
      "casting", "reparto", "fichaje", "confirmado", "oficial",
      "fecha de estreno", "release date", "secuela", "precuela", "reboot",
      "remake", "spin-off", "renovado", "cancelado", "taquilla", "box office",
      "rumor", "leak", "filtración", "rodaje",
    ],
  },
];

export const EXCLUDE_KEYWORDS: string[] = [
  "ranked", "best movies", "worst movies", "top 10", "every movie",
  "ending explained", "final explicado", "where to watch", "dónde ver",
  "streaming guide", "quiz", "trivia", "wordle", "connections",
  "funko", "lego", "merch", "merchandise", "action figure",
  "deal", "deals", "discount", "amazon", "prime day", "black friday",
  "oferta", "descuento", "patch notes", "dlc", "xbox game pass",
  "ps plus", "nintendo switch", "steam sale", "walkthrough", "tier list",
  "nfl", "nba", "mlb",
];

function escapeRegex(term: string): string {
  return term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const compiledPositive = POSITIVE_KEYWORD_GROUPS.map((g) => ({
  weight: g.weight,
  regexes: g.terms.map((t) => new RegExp(`\\b${escapeRegex(t)}\\b`, "i")),
}));

const compiledExclude = EXCLUDE_KEYWORDS.map(
  (t) => new RegExp(`\\b${escapeRegex(t)}\\b`, "i")
);

export function isExcludedArticle(title: string, summary: string): boolean {
  const haystack = `${title} ${summary}`;
  const hasExcluded = compiledExclude.some((rx) => rx.test(haystack));
  if (!hasExcluded) return false;

  // Excepción: si menciona trailer/casting explícito de algo relevante, no descartar
  return !/\b(trailer|tráiler|casting|reparto|oficial)\b/i.test(title);
}

export function scoreArticle(
  title: string,
  summary: string,
  feedWeight: number,
  publishedAt: Date | null,
  nowMs = Date.now()
): number {
  const haystack = `${title} ${summary}`;
  let score = feedWeight * 2;

  for (const group of compiledPositive) {
    for (const rx of group.regexes) {
      if (rx.test(haystack)) {
        score += group.weight;
      }
    }
  }

  if (publishedAt) {
    const ageHours = (nowMs - publishedAt.getTime()) / 3_600_000;
    if (ageHours <= 1) score += 5;
    else if (ageHours <= 3) score += 3;
    else if (ageHours <= 6) score += 1;
  }

  return score;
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
