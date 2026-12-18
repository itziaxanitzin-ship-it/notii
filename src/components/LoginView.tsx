"use client";

import { useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";

export function LoginView({ supabase }: { supabase: SupabaseClient | null }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [signingIn, setSigningIn] = useState(false);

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
