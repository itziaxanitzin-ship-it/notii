"use client";

import { useState } from "react";

export interface ImageOption {
  source: string;
  url: string;
  label: string;
}

export interface PostItem {
  id: string;
  badge: string;
  titulo_blanco: string;
  titulo_amarillo: string;
  post_copy: string;
  hashtags: string;
  selected_image_url: string | null;
  image_source: string | null;
  image_options_json: ImageOption[];
  is_copied: boolean;
  created_at: string;
}

export function PostEditor({
  post,
  accessToken,
  onUpdated,
}: {
  post: PostItem;
  accessToken: string;
  onUpdated: (updated: PostItem) => void;
}) {
  const [badge, setBadge] = useState(post.badge);
  const [blanco, setBlanco] = useState(post.titulo_blanco);
  const [amarillo, setAmarillo] = useState(post.titulo_amarillo);
  const [copy, setCopy] = useState(post.post_copy);
  const [hashtags, setHashtags] = useState(post.hashtags);
  const [selectedImg, setSelectedImg] = useState(post.selected_image_url || "");
  const [imgSource, setImgSource] = useState(post.image_source || "");
  const [options, setOptions] = useState<ImageOption[]>(post.image_options_json || []);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState("");

  const renderUrl = `/api/posts/${post.id}/render?badge=${encodeURIComponent(
    badge
  )}&blanco=${encodeURIComponent(blanco)}&amarillo=${encodeURIComponent(
    amarillo
  )}&img=${encodeURIComponent(selectedImg)}`;

  async function saveChanges(overrides?: Partial<PostItem>) {
    setSaving(true);
    setFeedback("");
    try {
      const resp = await fetch(`/api/posts/${post.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          badge,
          titulo_blanco: blanco,
          titulo_amarillo: amarillo,
          post_copy: copy,
          hashtags,
          selected_image_url: selectedImg,
          image_source: imgSource,
          ...overrides,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || "Error guardando");
      onUpdated(data.post);
      setFeedback("Cambios guardados");
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Error al guardar");
    } finally {
      setSaving(false);
    }
  }

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setFeedback("");
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("postId", post.id);

      const resp = await fetch("/api/images/upload", {
        method: "POST",
        headers: { Authorization: `Bearer ${accessToken}` },
        body: form,
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || "Error subiendo imagen");

      setSelectedImg(data.url);
      setImgSource("user_upload");
      setOptions(data.post.image_options_json || []);
      onUpdated(data.post);
      setFeedback("Imagen subida y seleccionada");
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Error subiendo imagen");
    } finally {
      setUploading(false);
    }
  }

  async function copyPostText() {
    const fullText = `${copy}\n\n${hashtags}`.trim();
    await navigator.clipboard.writeText(fullText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    await saveChanges({ is_copied: true });
  }

  async function downloadImage() {
    const downloadUrl = `${renderUrl}&download=1`;
    if (navigator.share && navigator.canShare) {
      try {
        const res = await fetch(downloadUrl);
        const blob = await res.blob();
        const file = new File([blob], `notii-post-${post.id}.png`, { type: "image/png" });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: "Post Notii 1080x1080" });
          return;
        }
      } catch {
        // Fallback a descarga directa
      }
    }
    const a = document.createElement("a");
    a.href = downloadUrl;
    a.download = `notii-post-${post.id}.png`;
    a.click();
  }

  return (
    <div className="space-y-4 rounded-2xl border border-white/10 bg-white/5 p-4">
      {/* Vista previa 1080x1080 */}
      <div className="overflow-hidden rounded-xl border border-white/10 bg-[#12161E]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={renderUrl} alt="Vista previa 1080x1080" className="aspect-square w-full object-cover" />
      </div>

      {/* Selector de imagen multi-fuente */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Elige imagen
          </span>
          <label className="cursor-pointer rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20">
            {uploading ? "Subiendo..." : "+ Subir foto iOS"}
            <input type="file" accept="image/*" className="hidden" onChange={handleUpload} disabled={uploading} />
          </label>
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1">
          {options.map((opt, idx) => {
            const active = selectedImg === opt.url;
            return (
              <button
                key={`${opt.url}-${idx}`}
                type="button"
                onClick={() => {
                  setSelectedImg(opt.url);
                  setImgSource(opt.source);
                }}
                className={`relative shrink-0 overflow-hidden rounded-lg border-2 transition ${
                  active ? "border-[#FFD200]" : "border-white/10 opacity-75"
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={opt.url} alt={opt.label} className="h-16 w-16 object-cover" />
                <span className="block max-w-16 truncate bg-black/80 px-1 py-0.5 text-[10px] text-zinc-200">
                  {opt.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Edición rápida de texto */}
      <div className="grid grid-cols-1 gap-2.5 text-xs">
        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="mb-1 block text-zinc-400">Badge</label>
            <input
              value={badge}
              onChange={(e) => setBadge(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-black/30 px-2.5 py-2 text-white"
            />
          </div>
          <div className="col-span-2">
            <label className="mb-1 block text-zinc-400">Titular blanco</label>
            <input
              value={blanco}
              onChange={(e) => setBlanco(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-black/30 px-2.5 py-2 text-white"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-zinc-400">Titular amarillo</label>
          <input
            value={amarillo}
            onChange={(e) => setAmarillo(e.target.value)}
            className="w-full rounded-lg border border-white/10 bg-black/30 px-2.5 py-2 text-[#FFD200]"
          />
        </div>

        <div>
          <label className="mb-1 block text-zinc-400">Texto del post</label>
          <textarea
            rows={4}
            value={copy}
            onChange={(e) => setCopy(e.target.value)}
            className="w-full rounded-lg border border-white/10 bg-black/30 px-2.5 py-2 text-white"
          />
        </div>

        <div>
          <label className="mb-1 block text-zinc-400">Hashtags</label>
          <input
            value={hashtags}
            onChange={(e) => setHashtags(e.target.value)}
            className="w-full rounded-lg border border-white/10 bg-black/30 px-2.5 py-2 text-zinc-300"
          />
        </div>
      </div>

      {feedback && <p className="text-xs text-emerald-400">{feedback}</p>}

      {/* Acciones finales */}
      <div className="grid grid-cols-3 gap-2 pt-1">
        <button
          type="button"
          onClick={() => saveChanges()}
          disabled={saving}
          className="rounded-xl border border-white/15 bg-white/10 py-2.5 text-xs font-semibold text-white"
        >
          {saving ? "..." : "Guardar"}
        </button>
        <button
          type="button"
          onClick={copyPostText}
          className="rounded-xl bg-[#FFD200] py-2.5 text-xs font-bold text-black"
        >
          {copied ? "¡Copiado!" : "Copiar texto"}
        </button>
        <button
          type="button"
          onClick={downloadImage}
          className="rounded-xl bg-[#D71919] py-2.5 text-xs font-bold text-white"
        >
          Guardar foto
        </button>
      </div>
    </div>
  );
}
