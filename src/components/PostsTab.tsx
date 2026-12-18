"use client";

import { PostEditor, type PostItem } from "./PostEditor";

interface PostsTabProps {
  posts: PostItem[];
  selectedPostId: string | null;
  onSelectPost: (postId: string | null) => void;
  accessToken: string;
  clearing: boolean;
  onDeletePost: (postId: string) => void;
  onPostUpdated: (updated: PostItem) => void;
}

export function PostsTab({
  posts,
  selectedPostId,
  onSelectPost,
  accessToken,
  clearing,
  onDeletePost,
  onPostUpdated,
}: PostsTabProps) {
  const editingPost = posts.find((p) => p.id === selectedPostId) || null;

  return (
    <section className="space-y-4">
      {editingPost ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => onSelectPost(null)}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-[#141923] px-3.5 py-1.5 text-xs font-semibold text-zinc-200 transition active:scale-95"
            >
              ← Volver a la lista
            </button>
            <button
              type="button"
              disabled={clearing}
              onClick={() => onDeletePost(editingPost.id)}
              className="rounded-full border border-red-500/30 bg-red-500/10 px-3.5 py-1.5 text-xs font-semibold text-red-300 transition active:scale-95 disabled:opacity-50"
            >
              Borrar post
            </button>
          </div>
          <PostEditor post={editingPost} accessToken={accessToken} onUpdated={onPostUpdated} />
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
              onClick={() => onSelectPost(p.id)}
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
  );
}
