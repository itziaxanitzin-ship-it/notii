"use client";

import { useState } from "react";
import { formatCycleSlot } from "@/lib/time";
import type { PostItem } from "./PostEditor";
import { SearchBox } from "./SearchBox";
import {
  CATEGORY_STYLES,
  type CandidateNews,
  type CycleHistoryItem,
  type HourlyCycle,
} from "./types";

interface CycleTabProps {
  cycle: HourlyCycle | null;
  candidates: CandidateNews[];
  cycleHistory: CycleHistoryItem[];
  activePost: PostItem | null;
  countdown: string;
  triggerBusy: "cycle" | "summary" | null;
  clearing: boolean;
  rerolling: boolean;
  rerollMsg: string;
  selectingId: string | null;
  searchQuery: string;
  onSearchQueryChange: (val: string) => void;
  searching: boolean;
  searchResults: CandidateNews["news_items"][] | null;
  onClearSearchResults: () => void;
  onSearch: (e: React.FormEvent) => void;
  creatingFromSearchId: string | null;
  onCreatePostFromSearch: (newsItemId: string) => void;
  onTriggerCycle: () => void;
  onClearAll: () => void;
  onOpenPost: (postId: string) => void;
  onReroll: () => void;
  onSelectCandidate: (newsItemId: string) => void;
}

export function CycleTab({
  cycle,
  candidates,
  cycleHistory,
  activePost,
  countdown,
  triggerBusy,
  clearing,
  rerolling,
  rerollMsg,
  selectingId,
  searchQuery,
  onSearchQueryChange,
  searching,
  searchResults,
  onClearSearchResults,
  onSearch,
  creatingFromSearchId,
  onCreatePostFromSearch,
  onTriggerCycle,
  onClearAll,
  onOpenPost,
  onReroll,
  onSelectCandidate,
}: CycleTabProps) {
  const [showHistory, setShowHistory] = useState(false);

  return (
    <section className="space-y-4">
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={triggerBusy !== null}
          onClick={onTriggerCycle}
          className="flex-1 rounded-full bg-[#D71919] py-2.5 text-xs font-bold text-white shadow-md shadow-[#D71919]/25 transition active:scale-95 disabled:opacity-50"
        >
          {triggerBusy === "cycle" ? "Buscando noticias..." : "Probar ciclo ahora"}
        </button>
        <button
          type="button"
          disabled={clearing}
          onClick={onClearAll}
          className="rounded-full border border-white/15 bg-[#141923] px-3.5 py-2.5 text-xs font-semibold text-zinc-300 transition active:scale-95 disabled:opacity-50"
        >
          {clearing ? "Borrando..." : "Borrar noticias"}
        </button>
      </div>

      <SearchBox
        searchQuery={searchQuery}
        onSearchQueryChange={onSearchQueryChange}
        searching={searching}
        searchResults={searchResults}
        onClearResults={onClearSearchResults}
        onSearch={onSearch}
        creatingFromSearchId={creatingFromSearchId}
        onCreatePost={onCreatePostFromSearch}
      />

      {!cycle ? (
        <div className="rounded-3xl border border-white/[0.08] bg-[#141923] p-6 text-center">
          <p className="text-sm font-semibold text-white">Sin ciclo activo ahora</p>
          <p className="mt-1 text-xs leading-relaxed text-zinc-400">
            Los ciclos horarios corren cada hora entre 08:00 y 19:00. Pulsa &ldquo;Probar ciclo ahora&rdquo; cuando quieras.
          </p>
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between rounded-3xl border border-white/[0.08] bg-[#141923] p-4 shadow-lg shadow-black/25">
            <div>
              <div className="flex items-center gap-2">
                {cycle.status === "waiting_selection" && (
                  <span className="h-2 w-2 animate-pulse rounded-full bg-[#FFD200]" />
                )}
                <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  Ciclo {formatCycleSlot(cycle.cycle_hour, cycle.cycle_minute ?? 0)}
                </p>
              </div>
              <p className="mt-0.5 text-base font-bold text-white">
                {cycle.status === "waiting_selection"
                  ? "Elige tu noticia"
                  : cycle.status === "completed_manual"
                  ? "Elegida manualmente"
                  : cycle.status === "completed_auto"
                  ? "Generada automáticamente"
                  : "Sin noticias nuevas"}
              </p>
            </div>
            {cycle.status === "waiting_selection" && (
              <div className="rounded-2xl bg-[#FFD200] px-3.5 py-2 font-mono text-base font-black tabular-nums text-black shadow-md shadow-[#FFD200]/20">
                {countdown}
              </div>
            )}
          </div>

          {activePost && (
            <button
              type="button"
              onClick={() => onOpenPost(activePost.id)}
              className="flex w-full items-center gap-3 rounded-2xl border border-emerald-500/30 bg-[#141923] p-3 text-left transition active:scale-[0.99]"
            >
              {activePost.selected_image_url && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={activePost.selected_image_url}
                  alt=""
                  className="h-12 w-12 shrink-0 rounded-xl object-cover"
                />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="rounded bg-[#D71919] px-1.5 py-0.5 text-[10px] font-bold text-white">
                    {activePost.badge}
                  </span>
                  <span className="text-[11px] font-medium text-emerald-400">
                    Noticia elegida
                  </span>
                </div>
                <p className="mt-1 truncate text-xs font-bold text-white">
                  {activePost.titulo_blanco}{" "}
                  <span className="text-[#FFD200]">{activePost.titulo_amarillo}</span>
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-white">
                Abrir
              </span>
            </button>
          )}

          {candidates.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Candidatas ({candidates.length})
                </h2>
                <button
                  type="button"
                  disabled={rerolling}
                  onClick={onReroll}
                  className="rounded-full border border-white/15 bg-white/[0.06] px-3 py-1.5 text-[11px] font-semibold text-zinc-200 transition active:scale-95 disabled:opacity-50"
                >
                  {rerolling ? "Buscando..." : "Ninguna me gusta • Buscar otras"}
                </button>
              </div>

              {rerollMsg && (
                <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
                  {rerollMsg}
                </div>
              )}

              {candidates.map(({ rank_order, news_items: item }) => {
                const catStyle =
                  CATEGORY_STYLES[item.category] ||
                  "bg-white/10 text-zinc-300 border-white/15";
                const isChosen = cycle.selected_news_id === item.id;
                return (
                  <div
                    key={item.id}
                    className={`space-y-2.5 rounded-2xl border p-3.5 ${
                      isChosen
                        ? "border-emerald-500/40 bg-emerald-500/5"
                        : "border-white/[0.08] bg-[#141923]"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      {item.og_image_url && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={item.og_image_url}
                          alt=""
                          className="h-14 w-14 shrink-0 rounded-xl object-cover"
                        />
                      )}
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="truncate font-bold text-[#FFD200]">
                            #{rank_order} • {item.source_name}
                          </span>
                          <span
                            className={`shrink-0 rounded-none border px-2 py-0.5 text-[10px] font-semibold uppercase ${catStyle}`}
                          >
                            {item.category}
                          </span>
                        </div>
                        <h3 className="text-sm font-bold leading-snug text-white">
                          {item.title_es || item.title}
                        </h3>
                      </div>
                    </div>

                    <p className="line-clamp-2 text-xs leading-relaxed text-zinc-400">
                      {item.summary_es || item.summary}
                    </p>

                    <div className="flex items-center justify-between gap-2.5">
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-full border border-white/15 px-3.5 py-2 text-xs font-medium text-zinc-300 transition active:scale-95"
                      >
                        Nota
                      </a>
                      <button
                        type="button"
                        disabled={selectingId === item.id || isChosen}
                        onClick={() => onSelectCandidate(item.id)}
                        className={`flex-1 py-2 text-xs font-bold transition ${
                          isChosen
                            ? "cursor-default rounded-none border border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
                            : selectingId === item.id
                            ? "cursor-wait rounded-full bg-[#D71919]/50 text-white/70"
                            : "rounded-full bg-[#D71919] text-white shadow-md shadow-[#D71919]/25 active:scale-95"
                        }`}
                      >
                        {isChosen
                          ? "Elegida ✓"
                          : selectingId === item.id
                          ? "Generando..."
                          : cycle.selected_news_id
                          ? "Crear otro post"
                          : "Elegir noticia"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {cycleHistory.length > 0 && (
            <div className="space-y-2 pt-2">
              <button
                type="button"
                onClick={() => setShowHistory((v) => !v)}
                className="flex w-full items-center justify-between rounded-2xl border border-white/[0.08] bg-[#141923] px-4 py-3 text-xs font-semibold text-zinc-300"
              >
                <span>Historial de ciclos anteriores ({cycleHistory.length})</span>
                <span>{showHistory ? "Ocultar" : "Ver"}</span>
              </button>

              {showHistory && (
                <div className="space-y-2.5">
                  {cycleHistory.map((h) => (
                    <div
                      key={h.id}
                      className="space-y-1.5 rounded-2xl border border-white/[0.08] bg-[#141923]/70 p-3.5"
                    >
                      <div className="flex items-center justify-between text-[11px] text-zinc-400">
                        <span className="font-bold text-white">
                          Ciclo {formatCycleSlot(h.cycle_hour, h.cycle_minute ?? 0)}
                        </span>
                        <span>{h.status}</span>
                      </div>
                      <ul className="space-y-1 text-xs">
                        {h.candidates.map((c) => {
                          const picked = h.selected_news_id === c.news_items.id;
                          return (
                            <li
                              key={c.news_items.id}
                              className={picked ? "font-semibold text-emerald-400" : "text-zinc-400"}
                            >
                              {picked ? "✓ " : "• "}
                              {c.news_items.title_es || c.news_items.title}
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
