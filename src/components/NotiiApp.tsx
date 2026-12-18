"use client";

import { useCallback, useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseBrowser } from "@/lib/supabase";
import { PushManager } from "./PushManager";
import { PostEditor, PostItem } from "./PostEditor";

type Tab = "ciclo" | "resumen" | "posts";

interface CandidateNews {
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

interface HourlyCycle {
  id: string;
  cycle_hour: number;
  status: string;
  window_opens_at: string;
  window_closes_at: string;
  selected_news_id: string | null;
}

interface CycleHistoryItem extends HourlyCycle {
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

interface DailySummary {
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

const CATEGORY_STYLES: Record<string, string> = {
  indie: "bg-purple-500/20 text-purple-300 border-purple-500/30",
  marvel_dc: "bg-red-500/20 text-red-300 border-red-500/30",
  geek: "bg-amber-500/20 text-amber-300 border-amber-500/30",
  general: "bg-sky-500/20 text-sky-300 border-sky-500/30",
};

export function NotiiApp() {
  const [supabase, setSupabase] = useState<SupabaseClient | null>(null);
  const [configMissing, setConfigMissing] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [signingIn, setSigningIn] = useState(false);

  const [tab, setTab] = useState<Tab>("ciclo");
  const [refreshing, setRefreshing] = useState(false);
  const [refreshMsg, setRefreshMsg] = useState("");
  const [cycle, setCycle] = useState<HourlyCycle | null>(null);
  const [candidates, setCandidates] = useState<CandidateNews[]>([]);
  const [cycleHistory, setCycleHistory] = useState<CycleHistoryItem[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [activePost, setActivePost] = useState<PostItem | null>(null);
  const [selectingId, setSelectingId] = useState<string | null>(null);
  const [countdown, setCountdown] = useState("00:00");

  const [summary, setSummary] = useState<DailySummary | null>(null);
  const [todayNews, setTodayNews] = useState<CandidateNews["news_items"][]>([]);
  const [summaryCat, setSummaryCat] = useState("all");
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);
  const [triggerBusy, setTriggerBusy] = useState<"cycle" | "summary" | null>(null);
  const [triggerError, setTriggerError] = useState("");
  const [rerolling, setRerolling] = useState(false);
  const [rerollMsg, setRerollMsg] = useState("");
  const [clearing, setClearing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<CandidateNews["news_items"][] | null>(null);
  const [creatingFromSearchId, setCreatingFromSearchId] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const t = params.get("tab");
    if (t === "resumen" || t === "posts" || t === "ciclo") setTab(t);

    let client: SupabaseClient;
    try {
      client = createSupabaseBrowser();
      setSupabase(client);
    } catch {
      setConfigMissing(true);
      setAuthLoading(false);
      return;
    }

    client.auth.getSession().then(({ data }) => {
      setToken(data.session?.access_token ?? null);
      setAuthLoading(false);
    });

    const { data: sub } = client.auth.onAuthStateChange((_ev, session) => {
      setToken(session?.access_token ?? null);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const loadData = useCallback(async (showFeedback = false) => {
    if (!token) return;
    setRefreshing(true);
    try {
      const headers = { Authorization: `Bearer ${token}` };
      const [cycleRes, sumRes, postsRes] = await Promise.all([
        fetch("/api/cycles/current", { headers, cache: "no-store" }).then((r) => r.json()).catch(() => ({})),
        fetch("/api/summary/today", { headers, cache: "no-store" }).then((r) => r.json()).catch(() => ({})),
        fetch("/api/posts", { headers, cache: "no-store" }).then((r) => r.json()).catch(() => ({})),
      ]);

      setCycle(cycleRes.cycle || null);
      setCandidates(cycleRes.candidates || []);
      setCycleHistory(cycleRes.history || []);
      setActivePost(cycleRes.post || null);
      setSummary(sumRes.summary || null);
      setTodayNews(sumRes.todayNews || []);
      setPosts(postsRes.posts || []);
      if (showFeedback) {
        setRefreshMsg("Actualizado");
        setTimeout(() => setRefreshMsg(""), 2000);
      }
    } finally {
      setRefreshing(false);
    }
  }, [token]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!cycle || cycle.status !== "waiting_selection") {
      setCountdown("00:00");
      return;
    }

    const updateTimer = () => {
      const diff = Math.max(0, new Date(cycle.window_closes_at).getTime() - Date.now());
      const mins = Math.floor(diff / 60_000);
      const secs = Math.floor((diff % 60_000) / 1000);
      setCountdown(`${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`);
    };

    updateTimer();
    const id = setInterval(updateTimer, 1000);
    return () => clearInterval(id);
  }, [cycle]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    setAuthError("");
    setSigningIn(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setAuthError(error.message);
    } finally {
      setSigningIn(false);
    }
  }

  async function handleLogout() {
    if (!supabase) return;
    await supabase.auth.signOut();
  }

  async function triggerManual(action: "cycle" | "summary") {
    if (!token) return;
    setTriggerBusy(action);
    setTriggerError("");
    try {
      const resp = await fetch("/api/manual/trigger", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || "Error al ejecutar prueba");
      if (data.warning) setTriggerError(data.warning);
      await loadData();
    } catch (err) {
      setTriggerError(err instanceof Error ? err.message : "Error inesperado");
    } finally {
      setTriggerBusy(null);
    }
  }

  async function selectCandidate(newsItemId: string) {
    if (!cycle || !token) return;
    setSelectingId(newsItemId);
    setTriggerError("");
    try {
      const resp = await fetch(`/api/cycles/${cycle.id}/select`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ newsItemId }),
      });
      const rawText = await resp.text();
      let data: { error?: string; post?: PostItem } = {};
      try {
        data = JSON.parse(rawText);
      } catch {
        data = { error: `Error del servidor (HTTP ${resp.status})` };
      }
      if (!resp.ok) {
        setTriggerError(data.error || "No se pudo crear el post.");
        return;
      }
      if (data.post) {
        setActivePost(data.post);
        setSelectedPostId(data.post.id);
        setTab("posts");
        await loadData();
      }
    } catch (err) {
      setTriggerError(err instanceof Error ? err.message : "Error creando post.");
    } finally {
      setSelectingId(null);
    }
  }

  async function rerollCandidates() {
    if (!cycle || !token) return;
    setRerolling(true);
    setRerollMsg("");
    try {
      const resp = await fetch(`/api/cycles/${cycle.id}/reroll`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await resp.json();
      if (!resp.ok) {
        setRerollMsg(data.error || "Error al buscar otras noticias.");
        return;
      }
      if (data.empty) {
        setRerollMsg(data.message || "No hay más noticias nuevas para mostrar.");
      } else {
        await loadData();
      }
    } finally {
      setRerolling(false);
    }
  }

  async function clearData(target: "all" | "post", id?: string) {
    if (!token) return;
    const msg =
      target === "post"
        ? "¿Borrar este post?"
        : "¿Borrar todas las noticias, ciclos, resúmenes y posts guardados?";
    if (!window.confirm(msg)) return;

    setClearing(true);
    setTriggerError("");
    try {
      const resp = await fetch("/api/manual/clear", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ target, id }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || "Error al borrar");
      if (target === "post" && selectedPostId === id) {
        setSelectedPostId(null);
      }
      if (target === "all") {
        setSelectedPostId(null);
        setActivePost(null);
      }
      await loadData();
    } catch (err) {
      setTriggerError(err instanceof Error ? err.message : "Error al borrar");
    } finally {
      setClearing(false);
    }
  }

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!token || searchQuery.trim().length < 2) return;
    setSearching(true);
    setTriggerError("");
    try {
      const resp = await fetch(`/api/news/search?q=${encodeURIComponent(searchQuery.trim())}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || "Error buscando noticias");
      setSearchResults(data.results || []);
    } catch (err) {
      setTriggerError(err instanceof Error ? err.message : "Error buscando noticias");
    } finally {
      setSearching(false);
    }
  }

  async function createPostFromSearch(newsItemId: string) {
    if (!token) return;
    setCreatingFromSearchId(newsItemId);
    try {
      const resp = await fetch("/api/posts", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ newsItemId }),
      });
      const data = await resp.json();
      if (resp.ok && data.post) {
        setSelectedPostId(data.post.id);
        setTab("posts");
        await loadData();
      }
    } finally {
      setCreatingFromSearchId(null);
    }
  }

  if (authLoading) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-[#0B0E14] text-zinc-400">
        <span className="rounded-lg bg-[#D71919] px-3 py-1 text-xs font-black tracking-widest text-white">
          NOTII
        </span>
        <span className="text-xs">Cargando tu estudio de noticias...</span>
      </div>
    );
  }

  if (configMissing) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center bg-[#0B0E14] px-6 text-sm text-zinc-300">
        <p className="font-bold text-white">Faltan variables de entorno de Supabase</p>
        <p className="mt-2 text-zinc-400">
          Configura NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY en .env.local o en Vercel.
        </p>
      </div>
    );
  }

  if (!token) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center bg-[#0B0E14] px-6 py-10">
        <div className="mb-8 space-y-3">
          <span className="inline-block rounded-md bg-[#D71919] px-3 py-1 text-xs font-black tracking-widest text-white shadow-lg shadow-[#D71919]/30">
            NOTII • CINE & GEEK
          </span>
          <h1 className="text-3xl font-extrabold tracking-tight text-white">Bienvenido</h1>
          <p className="text-sm leading-relaxed text-zinc-400">
            Tu asistente diario de cine comercial, cine independiente y cultura geek.
          </p>
        </div>

        <form
          onSubmit={handleLogin}
          className="space-y-4 rounded-3xl border border-white/[0.08] bg-[#141923] p-5 shadow-2xl shadow-black/50"
        >
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-400">Correo</label>
            <input
              type="email"
              required
              autoComplete="email"
              placeholder="tu@correo.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-2xl border border-white/10 bg-[#0B0E14] px-4 py-3.5 text-base text-white outline-none focus:border-[#FFD200]/70"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-400">Contraseña</label>
            <input
              type="password"
              required
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-2xl border border-white/10 bg-[#0B0E14] px-4 py-3.5 text-base text-white outline-none focus:border-[#FFD200]/70"
            />
          </div>
          {authError && (
            <p className="rounded-xl bg-red-500/10 px-3 py-2 text-xs text-red-400">{authError}</p>
          )}
          <button
            type="submit"
            disabled={signingIn}
            className="w-full rounded-2xl bg-[#D71919] py-3.5 text-sm font-bold text-white shadow-lg shadow-[#D71919]/30 transition active:scale-[0.98] disabled:opacity-50"
          >
            {signingIn ? "Entrando..." : "Entrar"}
          </button>
        </form>
      </div>
    );
  }

  const editingPost = posts.find((p) => p.id === selectedPostId) || null;
  const highlights = (summary?.highlights_json || []).filter(
    (h) => summaryCat === "all" || h.category === summaryCat
  );
  const filteredTodayNews = todayNews.filter(
    (n) => summaryCat === "all" || n.category === summaryCat
  );

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col bg-[#0B0E14] pb-28 text-white">
      {/* Header iOS con Safe Area */}
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-white/[0.08] bg-[#0B0E14]/90 px-4 pb-3 pt-[max(12px,env(safe-area-inset-top))] backdrop-blur-xl">
        <div className="flex items-center gap-2.5">
          <span className="rounded-none bg-[#D71919] px-2.5 py-1 text-xs font-black tracking-wider text-white">
            NOTII
          </span>
          <span className="text-xs font-medium text-zinc-400">Cine • Indie • Geek</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => loadData(true)}
            disabled={refreshing}
            className="rounded-full border border-white/10 bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-zinc-200 transition active:scale-95 disabled:opacity-50"
          >
            {refreshing ? "Cargando..." : refreshMsg || "Actualizar"}
          </button>
          <button
            onClick={handleLogout}
            className="rounded-full border border-white/10 px-2.5 py-1.5 text-[11px] text-zinc-400 transition active:scale-95"
          >
            Salir
          </button>
        </div>
      </header>

      <main className="flex-1 space-y-4 px-4 pt-4">
        <PushManager accessToken={token} />
        {triggerError && (
          <p className="rounded-2xl bg-red-500/15 px-3.5 py-2.5 text-xs text-red-300">
            {triggerError}
          </p>
        )}

        {/* TAB 1: CICLO HORARIO */}
        {tab === "ciclo" && (
          <section className="space-y-4">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={triggerBusy !== null}
                onClick={() => triggerManual("cycle")}
                className="flex-1 rounded-full bg-[#D71919] py-2.5 text-xs font-bold text-white shadow-md shadow-[#D71919]/25 transition active:scale-95 disabled:opacity-50"
              >
                {triggerBusy === "cycle" ? "Buscando noticias..." : "Probar ciclo ahora"}
              </button>
              <button
                type="button"
                disabled={clearing}
                onClick={() => clearData("all")}
                className="rounded-full border border-white/15 bg-[#141923] px-3.5 py-2.5 text-xs font-semibold text-zinc-300 transition active:scale-95 disabled:opacity-50"
              >
                {clearing ? "Borrando..." : "Borrar noticias"}
              </button>
            </div>

            <form onSubmit={handleSearch} className="flex gap-2">
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (!e.target.value.trim()) setSearchResults(null);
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
                      setSearchResults(null);
                      setSearchQuery("");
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
                      <h3 className="text-sm font-bold text-white">
                        {item.title_es || item.title}
                      </h3>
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
                          onClick={() => createPostFromSearch(item.id)}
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
                        Ciclo {String(cycle.cycle_hour).padStart(2, "0")}:00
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
                    onClick={() => {
                      setSelectedPostId(activePost.id);
                      setTab("posts");
                    }}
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
                        onClick={rerollCandidates}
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
                              onClick={() => selectCandidate(item.id)}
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
                                Ciclo {String(h.cycle_hour).padStart(2, "0")}:00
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
        )}

        {/* TAB 2: RESUMEN DEL DÍA */}
        {tab === "resumen" && (
          <section className="space-y-4">
            <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
              {[
                ["all", "Todo"],
                ["indie", "Cine Indie"],
                ["marvel_dc", "Marvel / DC"],
                ["geek", "Geek"],
                ["general", "General"],
              ].map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setSummaryCat(key)}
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
                  onClick={() => triggerManual("summary")}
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
                    onClick={() => triggerManual("summary")}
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
                    <h3 className="text-sm font-bold text-white">
                      {item.title_es || item.title}
                    </h3>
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
                        onClick={() => createPostFromSearch(item.id)}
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
        )}

        {/* TAB 3: POSTS GENERADOS */}
        {tab === "posts" && (
          <section className="space-y-4">
            {editingPost ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setSelectedPostId(null)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-[#141923] px-3.5 py-1.5 text-xs font-semibold text-zinc-200 transition active:scale-95"
                  >
                    ← Volver a la lista
                  </button>
                  <button
                    type="button"
                    disabled={clearing}
                    onClick={() => clearData("post", editingPost.id)}
                    className="rounded-full border border-red-500/30 bg-red-500/10 px-3.5 py-1.5 text-xs font-semibold text-red-300 transition active:scale-95 disabled:opacity-50"
                  >
                    Borrar post
                  </button>
                </div>
                <PostEditor
                  post={editingPost}
                  accessToken={token}
                  onUpdated={(u) => {
                    setPosts((prev) => prev.map((p) => (p.id === u.id ? u : p)));
                    if (activePost?.id === u.id) setActivePost(u);
                  }}
                />
              </div>
            ) : posts.length === 0 ? (
              <div className="rounded-3xl border border-white/[0.08] bg-[#141923] p-6 text-center">
                <p className="text-sm font-semibold text-white">Sin posts generados todavía</p>
                <p className="mt-1 text-xs text-zinc-400">
                  Elige una noticia en la pestaña Ciclo para crear tu primer post 1080×1080.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                <h2 className="px-1 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Tus posts ({posts.length}) • Toca uno para abrir
                </h2>
                {posts.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => setSelectedPostId(p.id)}
                    className="flex w-full items-center gap-3 rounded-2xl border border-white/[0.08] bg-[#141923] p-3 text-left transition active:scale-[0.99]"
                  >
                    {p.selected_image_url && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={p.selected_image_url}
                        alt=""
                        className="h-12 w-12 shrink-0 rounded-xl object-cover"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <span className="inline-block rounded bg-[#D71919] px-1.5 py-0.5 text-[10px] font-bold text-white">
                        {p.badge}
                      </span>
                      <p className="mt-1 truncate text-xs font-bold text-white">
                        {p.titulo_blanco}{" "}
                        <span className="text-[#FFD200]">{p.titulo_amarillo}</span>
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                        p.is_copied
                          ? "bg-emerald-500/15 text-emerald-400"
                          : "bg-white/10 text-zinc-300"
                      }`}
                    >
                      {p.is_copied ? "Copiado" : "Abrir"}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>
        )}
      </main>

      {/* Barra de navegación inferior nativa iOS */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 mx-auto grid max-w-md grid-cols-3 border-t border-white/[0.08] bg-[#0B0E14]/90 pb-[max(8px,env(safe-area-inset-bottom))] pt-2 backdrop-blur-xl">
        <button
          onClick={() => setTab("ciclo")}
          className={`flex flex-col items-center gap-1 py-1.5 text-[11px] font-semibold transition ${
            tab === "ciclo" ? "text-[#FFD200]" : "text-zinc-500"
          }`}
        >
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <circle cx="12" cy="12" r="9" />
            <path strokeLinecap="round" d="M12 7v5l3 2" />
          </svg>
          <span>Ciclo 10m</span>
        </button>

        <button
          onClick={() => setTab("resumen")}
          className={`flex flex-col items-center gap-1 py-1.5 text-[11px] font-semibold transition ${
            tab === "resumen" ? "text-[#FFD200]" : "text-zinc-500"
          }`}
        >
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M19 20H5a2 2 0 01-2-2V6a2 2 0 012-2h10a2 2 0 012 2v1m2 13a2 2 0 01-2-2V7m2 13a2 2 0 002-2V9a2 2 0 00-2-2h-2" />
          </svg>
          <span>Resumen</span>
        </button>

        <button
          onClick={() => setTab("posts")}
          className={`flex flex-col items-center gap-1 py-1.5 text-[11px] font-semibold transition ${
            tab === "posts" ? "text-[#FFD200]" : "text-zinc-500"
          }`}
        >
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <rect x="3" y="3" width="18" height="18" rx="3" />
            <circle cx="8.5" cy="8.5" r="1.5" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 15l-5-5L5 21" />
          </svg>
          <span>Posts</span>
        </button>
      </nav>
    </div>
  );
}
