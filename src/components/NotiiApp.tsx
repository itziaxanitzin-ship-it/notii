"use client";

import { useCallback, useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseBrowser } from "@/lib/supabase";
import { PushManager } from "./PushManager";
import type { PostItem } from "./PostEditor";
import { LoginView } from "./LoginView";
import { CycleTab } from "./CycleTab";
import { SummaryTab } from "./SummaryTab";
import { PostsTab } from "./PostsTab";
import type {
  CandidateNews,
  CycleHistoryItem,
  DailySummary,
  HourlyCycle,
  Tab,
} from "./types";

export function NotiiApp() {
  const [supabase] = useState<SupabaseClient | null>(() => {
    if (typeof window === "undefined") return null;
    try {
      return createSupabaseBrowser();
    } catch {
      return null;
    }
  });
  const configMissing = typeof window !== "undefined" && !supabase;
  const [token, setToken] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(() => Boolean(supabase));

  const [tab, setTab] = useState<Tab>(() => {
    if (typeof window === "undefined") return "ciclo";
    const t = new URLSearchParams(window.location.search).get("tab");
    return t === "resumen" || t === "posts" || t === "ciclo" ? t : "ciclo";
  });
  const [refreshing, setRefreshing] = useState(false);
  const [refreshMsg, setRefreshMsg] = useState("");
  const [cycle, setCycle] = useState<HourlyCycle | null>(null);
  const [candidates, setCandidates] = useState<CandidateNews[]>([]);
  const [cycleHistory, setCycleHistory] = useState<CycleHistoryItem[]>([]);
  const [activePost, setActivePost] = useState<PostItem | null>(null);
  const [selectingId, setSelectingId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(0);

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
    if (!supabase) return;

    supabase.auth.getSession().then(({ data }) => {
      setToken(data.session?.access_token ?? null);
      setAuthLoading(false);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_ev, session) => {
      setToken(session?.access_token ?? null);
    });
    return () => sub.subscription.unsubscribe();
  }, [supabase]);

  const fetchAllData = useCallback(async (accessToken: string) => {
    const headers = { Authorization: `Bearer ${accessToken}` };
    const [cycleRes, sumRes, postsRes] = await Promise.all([
      fetch("/api/cycles/current", { headers, cache: "no-store" }).then((r) => r.json()).catch(() => ({})),
      fetch("/api/summary/today", { headers, cache: "no-store" }).then((r) => r.json()).catch(() => ({})),
      fetch("/api/posts", { headers, cache: "no-store" }).then((r) => r.json()).catch(() => ({})),
    ]);
    return { cycleRes, sumRes, postsRes };
  }, []);

  const loadData = useCallback(async (showFeedback = false) => {
    if (!token) return;
    setRefreshing(true);
    try {
      const { cycleRes, sumRes, postsRes } = await fetchAllData(token);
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
  }, [token, fetchAllData]);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    (async () => {
      const { cycleRes, sumRes, postsRes } = await fetchAllData(token);
      if (cancelled) return;
      setCycle(cycleRes.cycle || null);
      setCandidates(cycleRes.candidates || []);
      setCycleHistory(cycleRes.history || []);
      setActivePost(cycleRes.post || null);
      setSummary(sumRes.summary || null);
      setTodayNews(sumRes.todayNews || []);
      setPosts(postsRes.posts || []);
    })();
    return () => {
      cancelled = true;
    };
  }, [token, fetchAllData]);

  useEffect(() => {
    if (!cycle || cycle.status !== "waiting_selection") return;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [cycle]);

  const countdown = (() => {
    if (!cycle || cycle.status !== "waiting_selection" || nowMs === 0) return "00:00";
    const diff = Math.max(0, new Date(cycle.window_closes_at).getTime() - nowMs);
    const mins = Math.floor(diff / 60_000);
    const secs = Math.floor((diff % 60_000) / 1000);
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  })();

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
    let confirmPhrase: string | undefined;
    if (target === "post") {
      if (!window.confirm("¿Borrar este post?")) return;
    } else {
      const typed = window.prompt(
        "Esta acción borrará todas las noticias, ciclos, resúmenes y posts.\nEscribe BORRAR TODO para confirmar:"
      );
      if (typed !== "BORRAR TODO") return;
      confirmPhrase = typed;
    }

    setClearing(true);
    setTriggerError("");
    try {
      const resp = await fetch("/api/manual/clear", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ target, id, confirm: confirmPhrase }),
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
    return <LoginView supabase={supabase} />;
  }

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

        {tab === "ciclo" && (
          <CycleTab
            cycle={cycle}
            candidates={candidates}
            cycleHistory={cycleHistory}
            activePost={activePost}
            countdown={countdown}
            triggerBusy={triggerBusy}
            clearing={clearing}
            rerolling={rerolling}
            rerollMsg={rerollMsg}
            selectingId={selectingId}
            searchQuery={searchQuery}
            onSearchQueryChange={setSearchQuery}
            searching={searching}
            searchResults={searchResults}
            onClearSearchResults={() => setSearchResults(null)}
            onSearch={handleSearch}
            creatingFromSearchId={creatingFromSearchId}
            onCreatePostFromSearch={createPostFromSearch}
            onTriggerCycle={() => triggerManual("cycle")}
            onClearAll={() => clearData("all")}
            onOpenPost={(postId) => {
              setSelectedPostId(postId);
              setTab("posts");
            }}
            onReroll={rerollCandidates}
            onSelectCandidate={selectCandidate}
          />
        )}

        {tab === "resumen" && (
          <SummaryTab
            summary={summary}
            todayNews={todayNews}
            summaryCat={summaryCat}
            onSummaryCatChange={setSummaryCat}
            triggerBusy={triggerBusy}
            onTriggerSummary={() => triggerManual("summary")}
            creatingFromSearchId={creatingFromSearchId}
            onCreatePost={createPostFromSearch}
          />
        )}

        {tab === "posts" && (
          <PostsTab
            posts={posts}
            selectedPostId={selectedPostId}
            onSelectPost={setSelectedPostId}
            accessToken={token}
            clearing={clearing}
            onDeletePost={(postId) => clearData("post", postId)}
            onPostUpdated={(u) => {
              setPosts((prev) => prev.map((p) => (p.id === u.id ? u : p)));
              if (activePost?.id === u.id) setActivePost(u);
            }}
          />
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
