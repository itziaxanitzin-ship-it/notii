"use client";

import type { CandidateNews } from "./types";

interface SearchBoxProps {
  searchQuery: string;
  onSearchQueryChange: (val: string) => void;
  searching: boolean;
  searchResults: CandidateNews["news_items"][] | null;
  onClearResults: () => void;
  onSearch: (e: React.FormEvent) => void;
  creatingFromSearchId: string | null;
  onCreatePost: (newsItemId: string) => void;
}

export function SearchBox({
  searchQuery,
  onSearchQueryChange,
  searching,
  searchResults,
  onClearResults,
  onSearch,
  creatingFromSearchId,
  onCreatePost,
}: SearchBoxProps) {
  return (
    <>
      <form onSubmit={onSearch} className="flex gap-2">
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => {
            onSearchQueryChange(e.target.value);
            if (!e.target.value.trim()) onClearResults();
          }}
          placeholder="Buscar noticia oficial (ej. Superman, A24)..."
          className="flex-1 rounded-full border border-white/10 bg-[#141923] px-4 py-2.5 text-sm text-white outline-none focus:border-[#FFD200]/70"
        />
        <button
          type="submit"
          disabled={searching || searchQuery.trim().length < 2}
          className="shrink-0 rounded-full bg-[#FFD200] px-4 py-2.5 text-xs font-bold text-black transition active:scale-95 disabled:opacity-50"
        >
          {searching ? "..." : "Buscar"}
        </button>
      </form>

      {searchResults !== null && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-semibold text-zinc-400">
              Resultados oficiales para &ldquo;{searchQuery}&rdquo; ({searchResults.length})
            </span>
            <button
              type="button"
              onClick={() => {
                onClearResults();
                onSearchQueryChange("");
              }}
              className="text-xs font-semibold text-[#FFD200]"
            >
              Cerrar búsqueda
            </button>
          </div>

          {searchResults.length === 0 ? (
            <div className="rounded-2xl border border-white/[0.08] bg-[#141923] p-5 text-center text-xs text-zinc-400">
              No se encontraron noticias en las fuentes oficiales con esa palabra.
            </div>
          ) : (
            searchResults.map((item) => (
              <div
                key={item.id}
                className="space-y-2 rounded-2xl border border-white/[0.08] bg-[#141923] p-3.5"
              >
                <div className="flex items-center justify-between text-[11px] text-zinc-400">
                  <span className="font-bold text-[#FFD200]">{item.source_name}</span>
                  <span className="uppercase">{item.category}</span>
                </div>
                <h3 className="text-sm font-bold text-white">{item.title_es || item.title}</h3>
                {(item.summary_es || item.summary) && (
                  <p className="line-clamp-2 text-xs text-zinc-400">
                    {item.summary_es || item.summary}
                  </p>
                )}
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
            ))
          )}
        </div>
      )}
    </>
  );
}
