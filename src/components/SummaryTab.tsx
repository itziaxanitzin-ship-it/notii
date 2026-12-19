"use client";

import { CATEGORY_STYLES, type CandidateNews, type DailySummary } from "./types";

interface SummaryTabProps {
  summary: DailySummary | null;
  todayNews: CandidateNews["news_items"][];
  summaryCat: string;
  onSummaryCatChange: (cat: string) => void;
  triggerBusy: "cycle" | "summary" | null;
  onTriggerSummary: () => void;
  creatingFromSearchId: string | null;
  onCreatePost: (newsItemId: string) => void;
}

export function SummaryTab({
  summary,
  todayNews,
  summaryCat,
  onSummaryCatChange,
  triggerBusy,
  onTriggerSummary,
  creatingFromSearchId,
  onCreatePost,
}: SummaryTabProps) {
  // TODO: eliminar normalización temporal en un par de días cuando ya no haya
  // filas o resúmenes de las últimas 24h con categorías legadas (indie/general).
  const normalizeLegacyCategory = (cat: string) =>
    cat === "indie" || cat === "general" ? "cine" : cat;

  const highlights = (summary?.highlights_json || []).filter(
    (h) => summaryCat === "all" || normalizeLegacyCategory(h.category) === summaryCat
  );
  const filteredTodayNews = todayNews.filter(
    (n) => summaryCat === "all" || normalizeLegacyCategory(n.category) === summaryCat
  );

  return (
    <section className="space-y-4">
      <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
        {[
          ["all", "Todo"],
          ["cine", "Cine"],
          ["series", "Series"],
          ["anime", "Anime"],
          ["videojuegos", "Videojuegos"],
          ["marvel_dc", "Marvel / DC"],
          ["geek", "Geek"],
        ].map(([key, label]) => (
          <button
            key={key}
            onClick={() => onSummaryCatChange(key)}
            className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold transition active:scale-95 ${
              summaryCat === key
                ? "bg-[#FFD200] text-black shadow-md shadow-[#FFD200]/20"
                : "border border-white/10 bg-[#141923] text-zinc-300"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {!summary ? (
        <div className="space-y-3 rounded-3xl border border-white/[0.08] bg-[#141923] p-6 text-center">
          <p className="text-sm font-semibold text-white">Aún no hay resumen de hoy</p>
          <p className="text-xs text-zinc-400">
            Se genera cada mañana automáticamente o puedes generarlo ahora mismo.
          </p>
          <button
            type="button"
            disabled={triggerBusy !== null}
            onClick={onTriggerSummary}
            className="w-full rounded-2xl bg-[#FFD200] py-3 text-xs font-bold text-black transition active:scale-95 disabled:opacity-50"
          >
            {triggerBusy === "summary" ? "Generando resumen..." : "Generar resumen ahora"}
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <p className="text-xs font-medium text-zinc-400">
              Edición del {summary.summary_date}
            </p>
            <button
              type="button"
              disabled={triggerBusy !== null}
              onClick={onTriggerSummary}
              className="rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold text-white transition active:scale-95 disabled:opacity-50"
            >
              {triggerBusy === "summary" ? "Generando..." : "Regenerar"}
            </button>
          </div>
          {highlights.map((h, i) => {
            const catStyle =
              CATEGORY_STYLES[h.category] || "bg-white/10 text-zinc-300 border-white/15";
            return (
              <a
                key={i}
                href={h.url}
                target="_blank"
                rel="noreferrer"
                className="block space-y-2 rounded-3xl border border-white/[0.08] bg-[#141923] p-4 transition active:scale-[0.99]"
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold text-[#FFD200]">{h.source}</span>
                  <span
                    className={`rounded-none border px-2 py-0.5 text-[10px] font-semibold uppercase ${catStyle}`}
                  >
                    {h.category}
                  </span>
                </div>
                <h3 className="text-sm font-bold leading-snug text-white">{h.title}</h3>
                <p className="text-xs leading-relaxed text-zinc-300">{h.summary}</p>
              </a>
            );
          })}
        </div>
      )}

      {filteredTodayNews.length > 0 && (
        <div className="space-y-2.5 pt-2">
          <h2 className="px-1 text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Todas las noticias guardadas hoy ({filteredTodayNews.length})
          </h2>
          {filteredTodayNews.map((item) => (
            <div
              key={item.id}
              className="space-y-2 rounded-2xl border border-white/[0.08] bg-[#141923]/80 p-3.5"
            >
              <div className="flex items-center justify-between text-[11px] text-zinc-400">
                <span className="font-bold text-[#FFD200]">{item.source_name}</span>
                <span className="uppercase">{item.category}</span>
              </div>
              <h3 className="text-sm font-bold text-white">{item.title_es || item.title}</h3>
              <div className="flex items-center justify-between gap-2 pt-1">
                <a
                  href={item.url}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-xl border border-white/10 px-3 py-1.5 text-xs text-zinc-300"
                >
                  Nota
                </a>
                <button
                  type="button"
                  disabled={creatingFromSearchId === item.id}
                  onClick={() => onCreatePost(item.id)}
                  className="flex-1 rounded-xl bg-[#D71919] py-2 text-xs font-bold text-white disabled:opacity-50"
                >
                  {creatingFromSearchId === item.id ? "Creando post..." : "Crear post"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
