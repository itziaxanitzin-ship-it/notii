export type Tab = "ciclo" | "resumen" | "posts";

export interface CandidateNews {
  rank_order: number;
  news_items: {
    id: string;
    source_name: string;
    title: string;
    title_es: string | null;
    summary: string | null;
    summary_es: string | null;
    url: string;
    og_image_url: string | null;
    category: string;
    relevance_score: number;
  };
}

export interface HourlyCycle {
  id: string;
  cycle_hour: number;
  status: string;
  window_opens_at: string;
  window_closes_at: string;
  selected_news_id: string | null;
}

export interface CycleHistoryItem extends HourlyCycle {
  candidates: Array<{
    rank_order: number;
    news_items: {
      id: string;
      source_name: string;
      title: string;
      title_es: string | null;
      url: string;
    };
  }>;
}

export interface DailySummary {
  summary_date: string;
  content_markdown: string;
  highlights_json: Array<{
    category: string;
    title: string;
    summary: string;
    url: string;
    source: string;
  }>;
}

export const CATEGORY_STYLES: Record<string, string> = {
  indie: "bg-purple-500/20 text-purple-300 border-purple-500/30",
  marvel_dc: "bg-red-500/20 text-red-300 border-red-500/30",
  geek: "bg-amber-500/20 text-amber-300 border-amber-500/30",
  general: "bg-sky-500/20 text-sky-300 border-sky-500/30",
};
