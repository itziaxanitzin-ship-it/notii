/**
 * Script de calibración en SOLO LECTURA (sin escrituras en Supabase).
 * Uso:
 *   npx tsx scripts/calibrate-classifier.ts
 *   npx tsx scripts/calibrate-classifier.ts --file ./export.json
 *   npx tsx scripts/calibrate-classifier.ts --db
 */
import fs from "node:fs";
import { computeAiFinalScore, isExcludedArticle } from "../src/lib/filters";
import { classifyPendingArticles, type ClassifyArticleInput } from "../src/lib/gemini";
import { getSupabaseAdmin } from "../src/lib/supabase";

interface CalibrationRow extends ClassifyArticleInput {
  used_for_post: boolean;
  source_count: number;
  published_at: string | null;
}

const DEFAULT_TEST_ARTICLES: CalibrationRow[] = [
  {
    id: "cal-halo-1",
    source_name: "Variety Film",
    title: "Paramount Announces Live-Action Halo and Warcraft Feature Films Under New Studios Deal",
    snippet: "Paramount has struck a joint deal to develop both Halo and Warcraft theatrical movies.",
    used_for_post: true,
    source_count: 3,
    published_at: new Date().toISOString(),
  },
  {
    id: "cal-halo-2",
    source_name: "Deadline",
    title: "Halo Movie Officially Moving Forward at Paramount",
    snippet: "As part of its newly announced studio partnership, Paramount is developing a Halo feature film.",
    used_for_post: false,
    source_count: 2,
    published_at: new Date().toISOString(),
  },
  {
    id: "cal-warcraft-3",
    source_name: "The Hollywood Reporter",
    title: "Warcraft Film Adaptation in the Works Alongside Halo Deal",
    snippet: "The new Paramount agreement also sets a new Warcraft movie into active development.",
    used_for_post: false,
    source_count: 2,
    published_at: new Date().toISOString(),
  },
  {
    id: "cal-zelda-1",
    source_name: "IGN Movies",
    title: "Nintendo Direct Reveals First Details on The Legend of Zelda Live-Action Movie",
    snippet: "Nintendo shared casting and release updates for the live-action Legend of Zelda film during today's Direct.",
    used_for_post: true,
    source_count: 4,
    published_at: new Date().toISOString(),
  },
  {
    id: "cal-raimi-1",
    source_name: "Deadline",
    title: "Dylan O'Brien to Star in Sam Raimi's New Thriller Send Help",
    snippet: "Dylan O'Brien joins the cast of Sam Raimi's upcoming survival thriller.",
    used_for_post: true,
    source_count: 2,
    published_at: new Date().toISOString(),
  },
  {
    id: "cal-pattinson-1",
    source_name: "Variety Film",
    title: "Robert Pattinson and Matt Reeves Tease Next Chapter of The Batman",
    snippet: "Pattinson and director Matt Reeves discussed where The Batman Part II is heading.",
    used_for_post: false,
    source_count: 2,
    published_at: new Date().toISOString(),
  },
  {
    id: "cal-dune3-1",
    source_name: "The Hollywood Reporter",
    title: "Dune: Part Three Secures Official China Release Date",
    snippet: "Denis Villeneuve's Dune: Part Three has been cleared for theatrical release in China.",
    used_for_post: true,
    source_count: 2,
    published_at: new Date().toISOString(),
  },
  {
    id: "cal-eggers-1",
    source_name: "IndieWire",
    title: "Robert Eggers Sets Next Gothic Horror Project at Focus Features",
    snippet: "Following Nosferatu, Robert Eggers has lined up his next feature film.",
    used_for_post: false,
    source_count: 2,
    published_at: new Date().toISOString(),
  },
  {
    id: "cal-doomsday-deaths",
    source_name: "ScreenRant",
    title: "Avengers: Doomsday Cast: All the Deaths and Major Spoilers Explained",
    snippet: "A breakdown of every character fate and twist in Avengers: Doomsday.",
    used_for_post: true,
    source_count: 1,
    published_at: new Date().toISOString(),
  },
  {
    id: "cal-doomsday-boxoffice",
    source_name: "Deadline",
    title: "Avengers: Doomsday Opens to Massive International Box Office Weekend",
    snippet: "Avengers: Doomsday posted huge opening weekend numbers across overseas markets.",
    used_for_post: true,
    source_count: 3,
    published_at: new Date().toISOString(),
  },
  {
    id: "cal-review-1",
    source_name: "IndieWire",
    title: "Review: A Stylish Sci-Fi Thriller That Runs Out of Steam in Act Three",
    snippet: "Critics weigh in on this weekend's studio sci-fi release.",
    used_for_post: false,
    source_count: 1,
    published_at: new Date().toISOString(),
  },
  {
    id: "cal-list-1",
    source_name: "Collider",
    title: "10 Best Movie Posters of the Year You Need to See",
    snippet: "A ranked gallery of our favorite theatrical posters released this year.",
    used_for_post: false,
    source_count: 1,
    published_at: new Date().toISOString(),
  },
  {
    id: "cal-binge-1",
    source_name: "ScreenRant",
    title: "5 Underrated Sci-Fi Series Perfect to Binge This Weekend",
    snippet: "Looking for something to binge? Check out these streaming picks.",
    used_for_post: false,
    source_count: 1,
    published_at: new Date().toISOString(),
  },
  {
    id: "cal-guide-1",
    source_name: "IGN Games",
    title: "How to Get Unlimited Gold Fast Using This Early-Game Exploit",
    snippet: "Follow our step-by-step walkthrough to farm infinite currency.",
    used_for_post: false,
    source_count: 1,
    published_at: new Date().toISOString(),
  },
];

async function loadArticles(): Promise<CalibrationRow[]> {
  const args = process.argv.slice(2);
  const fileIdx = args.indexOf("--file");
  if (fileIdx !== -1 && args[fileIdx + 1]) {
    const raw = JSON.parse(fs.readFileSync(args[fileIdx + 1], "utf8")) as Array<
      Partial<CalibrationRow> & { summary?: string }
    >;
    return raw.map((r, i) => ({
      id: r.id || `file-${i}`,
      source_name: r.source_name || "Unknown",
      title: r.title || "",
      snippet: (r.snippet || r.summary || "").slice(0, 220),
      used_for_post: Boolean(r.used_for_post),
      source_count: r.source_count ?? 1,
      published_at: r.published_at || null,
    }));
  }

  if (args.includes("--db")) {
    const supabase = getSupabaseAdmin();
    const cutoffIso = new Date(Date.now() - 24 * 3_600_000).toISOString();
    const { data, error } = await supabase
      .from("news_items")
      .select("id, source_name, title, summary, snippet, used_for_post, source_count, published_at")
      .gte("fetched_at", cutoffIso)
      .order("fetched_at", { ascending: false })
      .limit(100);

    if (error) {
      throw new Error(`Error leyendo Supabase (solo lectura): ${error.message}`);
    }

    return (data || [])
      .filter((r) => !isExcludedArticle(r.title, r.summary || r.snippet || ""))
      .map((r) => ({
        id: r.id,
        source_name: r.source_name,
        title: r.title,
        snippet: (r.snippet || r.summary || "").slice(0, 220),
        used_for_post: Boolean(r.used_for_post),
        source_count: r.source_count ?? 1,
        published_at: r.published_at,
      }));
  }

  return DEFAULT_TEST_ARTICLES;
}

async function main() {
  const articles = await loadArticles();
  console.log(`Evaluando ${articles.length} artículos en modo SOLO LECTURA...\n`);

  const allResults = [];
  const seenKeys: string[] = [];

  for (let i = 0; i < articles.length; i += 18) {
    const batch = articles.slice(i, i + 18);
    const res = await classifyPendingArticles(batch, seenKeys, 7000);
    if (res.status !== "ok") {
      console.error("Error en lote:", res.status, res.error);
      process.exitCode = 1;
      return;
    }
    for (const item of res.valid) {
      allResults.push(item);
      if (item.story_key && !seenKeys.includes(item.story_key)) {
        seenKeys.push(item.story_key);
      }
    }
  }

  const byId = new Map(articles.map((a) => [a.id, a]));
  const nowMs = Date.now();

  const tableRows = allResults.map((r) => {
    const orig = byId.get(r.id)!;
    const aiFinalScore = computeAiFinalScore(
      r.editorial_score,
      orig.source_count,
      orig.published_at,
      nowMs
    );
    return {
      title: orig.title.slice(0, 62),
      used_for_post: orig.used_for_post,
      source_count: orig.source_count,
      ai_category: r.category,
      ai_editorial_score: r.editorial_score,
      ai_is_filler: r.is_filler,
      ai_story_key: r.story_key,
      aiFinalScore,
    };
  });

  console.table(tableRows);

  // Chequeo de distribución (últimas 24h)
  const total = tableRows.length;
  const highCount = tableRows.filter((r) => r.ai_editorial_score >= 8).length;
  const midCount = tableRows.filter(
    (r) => r.ai_editorial_score >= 4 && r.ai_editorial_score <= 7
  ).length;
  const lowCount = tableRows.filter((r) => r.ai_editorial_score <= 3).length;
  const highPct = total > 0 ? (highCount / total) * 100 : 0;

  console.log("\n--- Chequeo de distribución ---");
  console.log(
    `Score >= 8: ${highCount}/${total} (${highPct.toFixed(1)}%) | Score 4-7: ${midCount}/${total} | Score 1-3: ${lowCount}/${total}`
  );
  if (highPct > 35) {
    console.warn(
      `ALERTA DE CALIBRACIÓN: ${highPct.toFixed(1)}% de las notas puntuaron >= 8 (> 35%). El prompt puede estar siendo demasiado generoso.`
    );
  } else {
    console.log("OK: Distribución de scores >= 8 dentro del umbral (<= 35%).");
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
