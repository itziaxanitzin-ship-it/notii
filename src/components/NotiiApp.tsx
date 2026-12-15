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

export function NotiiApp() {
  const [supabase, setSupabase] = useState<SupabaseClient | null>(null);
  const [configMissing, setConfigMissing] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");

  const [tab, setTab] = useState<Tab>("ciclo");
  const [cycle, setCycle] = useState<HourlyCycle | null>(null);
  const [candidates, setCandidates] = useState<CandidateNews[]>([]);
  const [activePost, setActivePost] = useState<PostItem | null>(null);
  const [selectingId, setSelectingId] = useState<string | null>(null);
  const [countdown, setCountdown] = useState("00:00");

  const [summary, setSummary] = useState<DailySummary | null>(null);
  const [summaryCat, setSummaryCat] = useState("all");
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);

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

  const loadData = useCallback(async () => {
    if (!token) return;
    const headers = { Authorization: `Bearer ${token}` };

    const [cycleRes, sumRes, postsRes] = await Promise.all([
      fetch("/api/cycles/current", { headers }).then((r) => r.json()).catch(() => ({})),
      fetch("/api/summary/today", { headers }).then((r) => r.json()).catch(() => ({})),
      fetch("/api/posts", { headers }).then((r) => r.json()).catch(() => ({})),
    ]);

    setCycle(cycleRes.cycle || null);
    setCandidates(cycleRes.candidates || []);
    setActivePost(cycleRes.post || null);
    setSummary(sumRes.summary || null);
    setPosts(postsRes.posts || []);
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
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) setAuthError(error.message);
  }

  async function selectCandidate(newsItemId: string) {
    if (!cycle || !token) return;
    setSelectingId(newsItemId);
    try {
      const resp = await fetch(`/api/cycles/${cycle.id}/select`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ newsItemId }),
      });
      const data = await resp.json();
      if (resp.ok && data.post) {
        setActivePost(data.post);
        setSelectedPostId(data.post.id);
        await loadData();
      }
    } finally {
      setSelectingId(null);
    }
  }

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#12161E] text-sm text-zinc-400">
        Cargando Notii...
      </div>
    );
  }

  if (configMissing) {
    return (
      <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center bg-[#12161E] px-6 text-sm text-zinc-300">
        <p className="font-bold text-white">Faltan variables de entorno de Supabase</p>
        <p className="mt-2 text-zinc-400">
          Configura NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY en .env.local o en Vercel.
        </p>
      </div>
    );
  }

  if (!token) {
    return (
      <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center bg-[#12161E] px-6">
        <div className="mb-6">
          <span className="inline-block bg-[#D71919] px-2.5 py-1 text-xs font-extrabold tracking-wider text-white">
            NOTII CINE & GEEK
          </span>
          <h1 className="mt-3 text-2xl font-bold text-white">Iniciar sesión</h1>
          <p className="text-sm text-zinc-400">Acceso privado para tus noticias y posts diarios.</p>
        </div>

        <form onSubmit={handleLogin} className="space-y-3">
          <input
            type="email"
            required
            placeholder="Correo"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-sm text-white"
          />
          <input
            type="password"
            required
            placeholder="Contraseña"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-sm text-white"
          />
          {authError && <p className="text-xs text-red-400">{authError}</p>}
          <button
            type="submit"
            className="w-full rounded-xl bg-[#D71919] py-3 text-sm font-bold text-white"
          >
            Entrar
          </button>
        </form>
      </div>
    );
  }

  const editingPost = posts.find((p) => p.id === selectedPostId) || activePost;
  const highlights = (summary?.highlights_json || []).filter(
    (h) => summaryCat === "all" || h.category === summaryCat
  );

  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col bg-[#12161E] pb-24 text-white">
      {/* Header */}
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-white/10 bg-[#12161E]/95 px-4 py-3 backdrop-blur">
        <div className="flex items-center gap-2">
          <span className="bg-[#D71919] px-2 py-0.5 text-xs font-black tracking-wide">NOTII</span>
          <span className="text-xs font-medium text-zinc-400">Cine • Indie • Geek</span>
        </div>
        <button
          onClick={loadData}
          className="rounded-lg border border-white/10 px-2.5 py-1 text-xs text-zinc-300"
        >
          Actualizar
        </button>
      </header>

      <main className="flex-1 space-y-4 p-4">
        <PushManager accessToken={token} />

        {/* TAB 1: CICLO HORARIO */}
        {tab === "ciclo" && (
          <section className="space-y-4">
            {!cycle ? (
              <div className="rounded-2xl border border-white/10 bg-white/5 p-5 text-center text-sm text-zinc-400">
                Aún no inicia el ciclo horario de hoy (08:00 a 19:00).
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/5 p-4">
                  <div>
                    <p className="text-xs uppercase tracking-wider text-zinc-400">
                      Ciclo {String(cycle.cycle_hour).padStart(2, "0")}:00
                    </p>
                    <p className="text-sm font-bold">
                      {cycle.status === "waiting_selection"
                        ? "Ventana abierta para elegir"
                        : cycle.status === "completed_manual"
                        ? "Elegida manualmente"
                        : cycle.status === "completed_auto"
                        ? "Generada automáticamente"
                        : "Sin noticias nuevas"}
                    </p>
                  </div>
                  {cycle.status === "waiting_selection" && (
                    <div className="rounded-xl bg-[#FFD200] px-3 py-1.5 text-sm font-black text-black">
                      {countdown}
                    </div>
                  )}
                </div>

                {activePost && (
                  <PostEditor
                    post={activePost}
                    accessToken={token}
                    onUpdated={(u) => {
                      setActivePost(u);
                      setPosts((prev) => prev.map((p) => (p.id === u.id ? u : p)));
                    }}
                  />
                )}

                {cycle.status === "waiting_selection" && (
                  <div className="space-y-3">
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                      Candidatas más relevantes
                    </h2>
                    {candidates.map(({ rank_order, news_items: item }) => (
                      <div
                        key={item.id}
                        className="space-y-2 rounded-2xl border border-white/10 bg-white/5 p-3.5"
                      >
                        <div className="flex items-center justify-between text-[11px] text-zinc-400">
                          <span className="font-semibold text-[#FFD200]">
                            #{rank_order} • {item.source_name}
                          </span>
                          <span className="rounded bg-white/10 px-1.5 py-0.5 uppercase">
                            {item.category}
                          </span>
                        </div>
                        <h3 className="text-sm font-bold leading-snug text-white">
                          {item.title_es || item.title}
                        </h3>
                        <p className="text-xs leading-relaxed text-zinc-300">
                          {item.summary_es || item.summary}
                        </p>
                        <div className="flex items-center justify-between pt-1">
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-xs text-zinc-400 underline"
                          >
                            Ver nota
                          </a>
                          <button
                            type="button"
                            disabled={selectingId === item.id}
                            onClick={() => selectCandidate(item.id)}
                            className="rounded-xl bg-[#D71919] px-3.5 py-2 text-xs font-bold text-white disabled:opacity-50"
                          >
                            {selectingId === item.id ? "Generando..." : "Elegir y crear post"}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </section>
        )}

        {/* TAB 2: RESUMEN DEL DÍA */}
        {tab === "resumen" && (
          <section className="space-y-3">
            <div className="flex gap-2 overflow-x-auto pb-1">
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
                  className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ${
                    summaryCat === key ? "bg-[#FFD200] text-black" : "bg-white/10 text-zinc-300"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {!summary ? (
              <div className="rounded-2xl border border-white/10 bg-white/5 p-5 text-center text-sm text-zinc-400">
                Aún no se genera el resumen del día.
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-xs text-zinc-400">Fecha: {summary.summary_date}</p>
                {highlights.map((h, i) => (
                  <a
                    key={i}
                    href={h.url}
                    target="_blank"
                    rel="noreferrer"
                    className="block space-y-1.5 rounded-2xl border border-white/10 bg-white/5 p-3.5"
                  >
                    <div className="flex items-center justify-between text-[11px] text-zinc-400">
                      <span className="font-semibold text-[#FFD200]">{h.source}</span>
                      <span className="uppercase">{h.category}</span>
                    </div>
                    <h3 className="text-sm font-bold text-white">{h.title}</h3>
                    <p className="text-xs text-zinc-300">{h.summary}</p>
                  </a>
                ))}
              </div>
            )}
          </section>
        )}

        {/* TAB 3: POSTS GENERADOS */}
        {tab === "posts" && (
          <section className="space-y-4">
            {editingPost && (
              <PostEditor
                post={editingPost}
                accessToken={token}
                onUpdated={(u) => {
                  setPosts((prev) => prev.map((p) => (p.id === u.id ? u : p)));
                  if (activePost?.id === u.id) setActivePost(u);
                }}
              />
            )}

            <div className="space-y-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Historial reciente
              </h2>
              {posts.map((p) => (
                <button
                  key={p.id}
                  onClick={() => setSelectedPostId(p.id)}
                  className={`flex w-full items-center justify-between rounded-xl border p-3 text-left ${
                    editingPost?.id === p.id
                      ? "border-[#FFD200] bg-white/10"
                      : "border-white/10 bg-white/5"
                  }`}
                >
                  <div>
                    <span className="inline-block bg-[#D71919] px-1.5 py-0.5 text-[10px] font-bold">
                      {p.badge}
                    </span>
                    <p className="mt-1 text-xs font-bold text-white">
                      {p.titulo_blanco} <span className="text-[#FFD200]">{p.titulo_amarillo}</span>
                    </p>
                  </div>
                  <span className="text-[11px] text-zinc-400">
                    {p.is_copied ? "Copiado" : "Editar"}
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}
      </main>

      {/* Barra de navegación inferior estilo iOS */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 mx-auto grid max-w-md grid-cols-3 border-t border-white/10 bg-[#12161E]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
        {(
          [
            ["ciclo", "Ciclo 10m"],
            ["resumen", "Resumen"],
            ["posts", "Posts"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`py-3.5 text-xs font-bold ${
              tab === key ? "text-[#FFD200]" : "text-zinc-400"
            }`}
          >
            {label}
          </button>
        ))}
      </nav>
    </div>
  );
}
