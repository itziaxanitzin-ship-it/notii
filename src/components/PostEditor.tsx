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
  const [yellowShadow, setYellowShadow] = useState(true);
  const [isItalic, setIsItalic] = useState(false);
  const [isBold, setIsBold] = useState(false);
  const [fontSize, setFontSize] = useState<number>(0); // 0 = automático
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState("");

  const renderUrl = `/api/posts/${post.id}/render?token=${encodeURIComponent(
    accessToken
  )}&badge=${encodeURIComponent(badge)}&blanco=${encodeURIComponent(
    blanco
  )}&amarillo=${encodeURIComponent(amarillo)}&img=${encodeURIComponent(
    selectedImg
  )}&shadow=${yellowShadow ? "1" : "0"}&italic=${isItalic ? "1" : "0"}&bold=${
    isBold ? "1" : "0"
  }${fontSize > 0 ? `&size=${fontSize}` : ""}`;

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
    <div className="space-y-4 rounded-3xl border border-white/[0.08] bg-[#141923] p-4 shadow-xl shadow-black/40">
      {/* Vista previa 1080x1080 */}
      <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#0B0E14] shadow-inner">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={renderUrl}
          alt="Vista previa 1080x1080"
          className="aspect-square w-full object-cover"
        />
      </div>

      {/* Selector de imagen multi-fuente */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            Elige imagen ({options.length})
          </span>
          <label className="cursor-pointer rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-white transition active:scale-95">
            {uploading ? "Subiendo..." : "+ Subir foto"}
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleUpload}
              disabled={uploading}
            />
          </label>
        </div>

        <div className="no-scrollbar flex gap-2.5 overflow-x-auto pb-1">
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
                className={`relative shrink-0 overflow-hidden rounded-xl border-2 transition active:scale-95 ${
                  active ? "border-[#FFD200] shadow-md shadow-[#FFD200]/20" : "border-white/10 opacity-70"
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={opt.url} alt={opt.label} className="h-18 w-18 object-cover" />
                <span className="block max-w-18 truncate bg-black/85 px-1.5 py-0.5 text-[10px] font-medium text-zinc-200">
                  {opt.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Edición rápida de texto */}
      <div className="space-y-3">
        <div className="grid grid-cols-3 gap-2.5">
          <div>
            <label className="mb-1 block text-[11px] font-medium text-zinc-400">Badge</label>
            <input
              value={badge}
              onChange={(e) => setBadge(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#0B0E14] px-3 py-2.5 text-sm font-semibold text-white outline-none focus:border-[#D71919]"
            />
          </div>
          <div className="col-span-2">
            <label className="mb-1 block text-[11px] font-medium text-zinc-400">Titular blanco</label>
            <input
              value={blanco}
              onChange={(e) => setBlanco(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#0B0E14] px-3 py-2.5 text-sm font-semibold text-white outline-none focus:border-white/40"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-medium text-zinc-400">Titular amarillo</label>
          <input
            value={amarillo}
            onChange={(e) => setAmarillo(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-[#0B0E14] px-3 py-2.5 text-sm font-semibold text-[#FFD200] outline-none focus:border-[#FFD200]/60"
          />
        </div>

        {/* Controles de estilo del titular */}
        <div className="space-y-2 rounded-2xl border border-white/[0.06] bg-[#0B0E14]/70 p-3">
          <span className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            Estilo del titular
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setYellowShadow((v) => !v)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition active:scale-95 ${
                yellowShadow
                  ? "bg-[#FFD200] text-black"
                  : "border border-white/10 bg-white/5 text-zinc-300"
              }`}
            >
              Sombra amarilla
            </button>
            <button
              type="button"
              onClick={() => setIsItalic((v) => !v)}
              className={`rounded-full px-3 py-1.5 text-xs italic transition active:scale-95 ${
                isItalic
                  ? "bg-white text-black font-bold"
                  : "border border-white/10 bg-white/5 text-zinc-300"
              }`}
            >
              Cursiva
            </button>
            <button
              type="button"
              onClick={() => setIsBold((v) => !v)}
              className={`rounded-full px-3 py-1.5 text-xs font-black transition active:scale-95 ${
                isBold
                  ? "bg-white text-black"
                  : "border border-white/10 bg-white/5 text-zinc-300"
              }`}
            >
              Negrita
            </button>
          </div>
          <div className="flex items-center justify-between gap-3 pt-1">
            <span className="text-xs text-zinc-400">
              Tamaño: <strong className="text-white">{fontSize === 0 ? "Auto" : `${fontSize}px`}</strong>
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setFontSize((s) => (s === 0 ? 58 : Math.max(32, s - 4)))}
                className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs font-bold text-white"
              >
                -
              </button>
              <button
                type="button"
                onClick={() => setFontSize((s) => (s === 0 ? 66 : Math.min(88, s + 4)))}
                className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs font-bold text-white"
              >
                +
              </button>
              {fontSize > 0 && (
                <button
                  type="button"
                  onClick={() => setFontSize(0)}
                  className="rounded-lg border border-white/10 px-2 py-1 text-[11px] text-zinc-400"
                >
                  Auto
                </button>
              )}
            </div>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-medium text-zinc-400">Texto del post</label>
          <textarea
            rows={4}
            value={copy}
            onChange={(e) => setCopy(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-[#0B0E14] px-3 py-2.5 text-sm leading-relaxed text-zinc-100 outline-none focus:border-white/30"
          />
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-medium text-zinc-400">Hashtags</label>
          <input
            value={hashtags}
            onChange={(e) => setHashtags(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-[#0B0E14] px-3 py-2.5 text-sm text-zinc-300 outline-none focus:border-white/30"
          />
        </div>
      </div>

      {feedback && (
        <p className="rounded-xl bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-400">
          {feedback}
        </p>
      )}

      {/* Acciones finales */}
      <div className="grid grid-cols-3 gap-2.5 pt-1">
        <button
          type="button"
          onClick={() => saveChanges()}
          disabled={saving}
          className="rounded-2xl border border-white/10 bg-white/[0.06] py-3 text-xs font-semibold text-white transition active:scale-95 disabled:opacity-50"
        >
          {saving ? "Guardando" : "Guardar"}
        </button>
        <button
          type="button"
          onClick={copyPostText}
          className="rounded-2xl bg-[#FFD200] py-3 text-xs font-bold text-black transition active:scale-95"
        >
          {copied ? "¡Copiado!" : "Copiar texto"}
        </button>
        <button
          type="button"
          onClick={downloadImage}
          className="rounded-2xl bg-[#D71919] py-3 text-xs font-bold text-white shadow-lg shadow-[#D71919]/25 transition active:scale-95"
        >
          Guardar foto
        </button>
      </div>
    </div>
  );
}
