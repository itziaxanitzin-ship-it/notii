"use client";

import { useEffect, useRef, useState } from "react";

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

function estimateTitleSize(blanco: string, amarillo: string): number {
  const maxLen = Math.max(blanco.length, amarillo.length);
  if (maxLen <= 18) return 72;
  if (maxLen <= 28) return 62;
  if (maxLen <= 38) return 52;
  return 44;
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

  // Collage 1, 2, 3 o 4 fotos
  const [layoutMode, setLayoutMode] = useState<"1" | "2" | "3" | "4">("1");
  const [activeSlot, setActiveSlot] = useState<number>(0);
  const [gridImgs, setGridImgs] = useState<string[]>(() => {
    const opts = (post.image_options_json || []).map((o) => o.url);
    const base = post.selected_image_url || opts[0] || "";
    return [opts[0] || base, opts[1] || base, opts[2] || base, opts[3] || base];
  });

  // Posiciones por cuadrante (para 2, 3 o 4 fotos)
  const [gridPos, setGridPos] = useState<Array<{ x: number; y: number }>>([
    { x: 50, y: 35 },
    { x: 50, y: 35 },
    { x: 50, y: 35 },
    { x: 50, y: 35 },
  ]);

  // Controles de estilo y mini editor táctil
  const [dragMode, setDragMode] = useState<"photo" | "text">("photo");
  const [posX, setPosX] = useState(50);
  const [posY, setPosY] = useState(35);
  const [zoom, setZoom] = useState(1);
  const [gradPct, setGradPct] = useState(78);
  const [textX, setTextX] = useState(6);
  const [textY, setTextY] = useState(72);
  const [textAlign, setTextAlign] = useState<"left" | "center" | "right">("left");
  const [c1, setC1] = useState("#FFFFFF");
  const [c2, setC2] = useState("#FFD200");
  const [badgeBg, setBadgeBg] = useState("#D71919");

  const [textShadowOn, setTextShadowOn] = useState(true);
  const [isItalic, setIsItalic] = useState(false);
  const [isBold, setIsBold] = useState(false);
  const [fontSize, setFontSize] = useState<number>(0);

  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState("");

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const [canvasWidth, setCanvasWidth] = useState(360);
  const dragStartRef = useRef<{
    clientX: number;
    clientY: number;
    startX: number;
    startY: number;
  } | null>(null);

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const update = () => setCanvasWidth(el.clientWidth || 360);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const scale = canvasWidth / 1080;
  const effectiveTitleSize =
    fontSize > 0 ? fontSize : estimateTitleSize(blanco.toUpperCase(), amarillo.toUpperCase());

  const gridQuery =
    layoutMode !== "1"
      ? `&layout=${layoutMode}&img1=${encodeURIComponent(gridImgs[0] || "")}&img2=${encodeURIComponent(
          gridImgs[1] || ""
        )}&img3=${encodeURIComponent(gridImgs[2] || "")}&img4=${encodeURIComponent(
          gridImgs[3] || ""
        )}&p1x=${Math.round(gridPos[0].x)}&p1y=${Math.round(gridPos[0].y)}&p2x=${Math.round(
          gridPos[1].x
        )}&p2y=${Math.round(gridPos[1].y)}&p3x=${Math.round(gridPos[2].x)}&p3y=${Math.round(
          gridPos[2].y
        )}&p4x=${Math.round(gridPos[3].x)}&p4y=${Math.round(gridPos[3].y)}`
      : "&layout=1";

  const renderUrl = `/api/posts/${post.id}/render?badge=${encodeURIComponent(
    badge
  )}&blanco=${encodeURIComponent(blanco)}&amarillo=${encodeURIComponent(
    amarillo
  )}&img=${encodeURIComponent(selectedImg)}${gridQuery}&shadow=${
    textShadowOn ? "1" : "0"
  }&italic=${isItalic ? "1" : "0"}&bold=${isBold ? "1" : "0"}&align=${textAlign}&grad=${gradPct}${
    fontSize > 0 ? `&size=${fontSize}` : ""
  }&posX=${Math.round(posX)}&posY=${Math.round(posY)}&zoom=${zoom.toFixed(
    2
  )}&textX=${Math.round(textX)}&textY=${Math.round(textY)}&c1=${encodeURIComponent(
    c1
  )}&c2=${encodeURIComponent(c2)}&badgeBg=${encodeURIComponent(badgeBg)}`;

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    const curPhoto = layoutMode === "1" ? { x: posX, y: posY } : gridPos[activeSlot];
    dragStartRef.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      startX: dragMode === "photo" ? curPhoto.x : textX,
      startY: dragMode === "photo" ? curPhoto.y : textY,
    };
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const start = dragStartRef.current;
    if (!start) return;

    const dxPct = ((e.clientX - start.clientX) / canvasWidth) * 100;
    const dyPct = ((e.clientY - start.clientY) / canvasWidth) * 100;

    if (dragMode === "photo") {
      const nextX = Math.min(100, Math.max(0, start.startX - dxPct));
      const nextY = Math.min(100, Math.max(0, start.startY - dyPct));
      if (layoutMode === "1") {
        setPosX(nextX);
        setPosY(nextY);
      } else {
        setGridPos((prev) =>
          prev.map((p, i) => (i === activeSlot ? { x: nextX, y: nextY } : p))
        );
      }
    } else {
      setTextX(Math.min(60, Math.max(0, start.startX + dxPct)));
      setTextY(Math.min(88, Math.max(12, start.startY + dyPct)));
    }
  }

  function handlePointerUp() {
    dragStartRef.current = null;
  }

  function resetPositions() {
    setPosX(50);
    setPosY(35);
    setGridPos([
      { x: 50, y: 35 },
      { x: 50, y: 35 },
      { x: 50, y: 35 },
      { x: 50, y: 35 },
    ]);
    setZoom(1);
    setGradPct(78);
    setTextX(6);
    setTextY(72);
    setTextAlign("left");
    setC1("#FFFFFF");
    setC2("#FFD200");
    setBadgeBg("#D71919");
  }

  function pickOptionImage(opt: ImageOption) {
    if (layoutMode !== "1") {
      setGridImgs((prev) => {
        const next = [...prev];
        next[activeSlot] = opt.url;
        return next;
      });
    } else {
      setSelectedImg(opt.url);
      setImgSource(opt.source);
    }
  }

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

      if (layoutMode !== "1") {
        setGridImgs((prev) => {
          const next = [...prev];
          next[activeSlot] = data.url;
          return next;
        });
      } else {
        setSelectedImg(data.url);
        setImgSource("user_upload");
      }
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
    const res = await fetch(downloadUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) {
      setFeedback("No se pudo generar la imagen");
      return;
    }
    const blob = await res.blob();
    if (navigator.share && navigator.canShare) {
      try {
        const file = new File([blob], `notii-post-${post.id}.png`, { type: "image/png" });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: "Post Notii 1080x1080" });
          return;
        }
      } catch {
        // Fallback a descarga directa
      }
    }
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = blobUrl;
    a.download = `notii-post-${post.id}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 10_000);
  }

  const gradBottom = (gradPct / 100).toFixed(2);
  const gradMid = ((gradPct * 0.55) / 100).toFixed(2);
  const alignItems =
    textAlign === "center" ? "center" : textAlign === "right" ? "flex-end" : "flex-start";

  const buildPreviewShadow = (color: string) =>
    [
      textShadowOn ? "0px 4px 10px #000000" : "",
      isBold ? `1px 0 0 ${color}, -1px 0 0 ${color}` : "",
    ]
      .filter(Boolean)
      .join(", ") || undefined;

  return (
    <div className="space-y-4 rounded-3xl border border-white/[0.08] bg-[#141923] p-4 shadow-xl shadow-black/40">
      {/* Barra superior del mini editor: 1, 2, 3 o 4 fotos + Mover Foto/Texto */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center rounded-full border border-white/10 bg-[#0B0E14] p-1">
          <span className="px-2 text-[10px] font-semibold text-zinc-500">Fotos:</span>
          {(["1", "2", "3", "4"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => {
                setLayoutMode(m);
                if (m !== "1") {
                  setDragMode("text");
                  if (activeSlot >= Number(m)) setActiveSlot(0);
                }
              }}
              className={`rounded-full px-2.5 py-1 text-xs font-bold transition ${
                layoutMode === m ? "bg-white text-black" : "text-zinc-400"
              }`}
            >
              {m}
            </button>
          ))}
        </div>

        <div className="flex rounded-full border border-white/10 bg-[#0B0E14] p-1">
          <button
            type="button"
            onClick={() => setDragMode("photo")}
            className={`rounded-full px-3 py-1 text-xs font-bold transition ${
              dragMode === "photo" ? "bg-[#D71919] text-white" : "text-zinc-300"
            }`}
          >
            Mover Foto
          </button>
          <button
            type="button"
            onClick={() => setDragMode("text")}
            className={`rounded-full px-3 py-1 text-xs font-bold transition ${
              dragMode === "text" ? "bg-[#FFD200] text-black" : "text-zinc-300"
            }`}
          >
            Mover Texto
          </button>
        </div>

        <button
          type="button"
          onClick={resetPositions}
          className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[11px] font-medium text-zinc-300 active:scale-95"
        >
          Restablecer
        </button>
      </div>

      {/* Selector de cuadrante en modo 2, 3 o 4 Fotos */}
      {layoutMode !== "1" && (
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-white/10 bg-[#0B0E14] px-3 py-2 text-xs">
          <span className="text-zinc-400">Editando cuadro:</span>
          <div className="flex gap-1.5">
            {Array.from({ length: Number(layoutMode) }, (_, slot) => (
              <button
                key={slot}
                type="button"
                onClick={() => setActiveSlot(slot)}
                className={`h-7 w-7 rounded-lg text-xs font-bold transition ${
                  activeSlot === slot
                    ? "bg-[#FFD200] text-black"
                    : "border border-white/15 bg-white/5 text-zinc-300"
                }`}
              >
                {slot + 1}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Lienzo táctil interactivo 1:1 (60fps en iPhone) */}
      <div
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        style={{ touchAction: "none", fontFamily: "Anton, Impact, sans-serif" }}
        className="relative aspect-square w-full select-none overflow-hidden rounded-2xl border border-white/10 bg-black"
      >
        {layoutMode === "2" ? (
          <div className="pointer-events-none absolute inset-0 grid grid-cols-2">
            {gridImgs.slice(0, 2).map((gUrl, idx) => (
              <div key={idx} className={`relative overflow-hidden bg-black ${activeSlot === idx ? "ring-2 ring-inset ring-[#FFD200]" : ""}`}>
                {gUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={gUrl} alt="" draggable={false} style={{ objectPosition: `${gridPos[idx].x}% ${gridPos[idx].y}%` }} className="h-full w-full object-cover" />
                )}
              </div>
            ))}
          </div>
        ) : layoutMode === "3" ? (
          <div className="pointer-events-none absolute inset-0 grid grid-cols-2">
            <div className={`relative overflow-hidden bg-black ${activeSlot === 0 ? "ring-2 ring-inset ring-[#FFD200]" : ""}`}>
              {gridImgs[0] && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={gridImgs[0]} alt="" draggable={false} style={{ objectPosition: `${gridPos[0].x}% ${gridPos[0].y}%` }} className="h-full w-full object-cover" />
              )}
            </div>
            <div className="grid grid-rows-2">
              {gridImgs.slice(1, 3).map((gUrl, idx) => (
                <div key={idx} className={`relative overflow-hidden bg-black ${activeSlot === idx + 1 ? "ring-2 ring-inset ring-[#FFD200]" : ""}`}>
                  {gUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={gUrl} alt="" draggable={false} style={{ objectPosition: `${gridPos[idx + 1].x}% ${gridPos[idx + 1].y}%` }} className="h-full w-full object-cover" />
                  )}
                </div>
              ))}
            </div>
          </div>
        ) : layoutMode === "4" ? (
          <div className="pointer-events-none absolute inset-0 grid grid-cols-2 grid-rows-2">
            {gridImgs.map((gUrl, idx) => (
              <div
                key={idx}
                className={`relative overflow-hidden bg-black ${
                  activeSlot === idx ? "ring-2 ring-inset ring-[#FFD200]" : ""
                }`}
              >
                {gUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={gUrl}
                    alt=""
                    draggable={false}
                    style={{ objectPosition: `${gridPos[idx].x}% ${gridPos[idx].y}%` }}
                    className="h-full w-full object-cover"
                  />
                )}
              </div>
            ))}
          </div>
        ) : (
          selectedImg && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={selectedImg}
              alt=""
              draggable={false}
              style={{
                objectPosition: `${posX}% ${posY}%`,
                transform: `scale(${zoom})`,
                transformOrigin: `${posX}% ${posY}%`,
              }}
              className="pointer-events-none absolute inset-0 h-full w-full object-cover"
            />
          )
        )}

        {/* Degradado inferior ajustable */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background: `linear-gradient(180deg, rgba(0,0,0,0) 35%, rgba(0,0,0,${gradMid}) 68%, rgba(0,0,0,${gradBottom}) 100%)`,
          }}
        />

        {/* Badge superior */}
        <div
          style={{
            top: `${65 * scale}px`,
            left: `${65 * scale}px`,
            backgroundColor: badgeBg,
            padding: `${8 * scale}px ${20 * scale}px`,
          }}
          className="pointer-events-none absolute flex items-center"
        >
          <span
            style={{
              color: "#FFFFFF",
              fontSize: `${32 * scale}px`,
              lineHeight: 1.1,
              letterSpacing: "0.02em",
            }}
          >
            {badge.toUpperCase()}
          </span>
        </div>

        {/* Titular bicolor arrastrable con el dedo */}
        <div
          style={{
            top: `${textY}%`,
            left: `${textX}%`,
            width: `${920 * scale}px`,
            gap: `${6 * scale}px`,
            alignItems,
          }}
          className={`pointer-events-none absolute flex flex-col ${
            dragMode === "text" || layoutMode !== "1"
              ? "rounded-lg outline-dashed outline-1 outline-[#FFD200]/70"
              : ""
          }`}
        >
          <span
            style={{
              color: c1,
              fontSize: `${effectiveTitleSize * scale}px`,
              lineHeight: 1.06,
              textAlign,
              transform: isItalic ? "skewX(-10deg)" : undefined,
              textShadow: buildPreviewShadow(c1),
            }}
          >
            {blanco.toUpperCase()}
          </span>
          <span
            style={{
              color: c2,
              fontSize: `${effectiveTitleSize * scale}px`,
              lineHeight: 1.06,
              textAlign,
              transform: isItalic ? "skewX(-10deg)" : undefined,
              textShadow: buildPreviewShadow(c2),
            }}
          >
            {amarillo.toUpperCase()}
          </span>
        </div>

        {/* Barra inferior */}
        <div
          style={{
            top: `${1015 * scale}px`,
            left: `${65 * scale}px`,
            width: `${155 * scale}px`,
            height: `${12 * scale}px`,
            backgroundColor: badgeBg,
          }}
          className="pointer-events-none absolute"
        />
      </div>

      {/* Sliders: Tamaño foto + Degradado */}
      <div className="space-y-2 rounded-2xl border border-white/[0.06] bg-[#0B0E14]/70 p-3">
        {layoutMode === "1" && (
          <div className="flex items-center gap-3">
            <span className="w-28 text-[11px] font-medium text-zinc-400">
              Tamaño foto ({zoom.toFixed(1)}x)
            </span>
            <input
              type="range"
              min={0.4}
              max={2.5}
              step={0.05}
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              className="flex-1 accent-[#D71919]"
            />
          </div>
        )}
        <div className="flex items-center gap-3">
          <span className="w-28 text-[11px] font-medium text-zinc-400">
            Degradado ({gradPct}%)
          </span>
          <input
            type="range"
            min={0}
            max={100}
            step={2}
            value={gradPct}
            onChange={(e) => setGradPct(Number(e.target.value))}
            className="flex-1 accent-[#FFD200]"
          />
        </div>
      </div>

      {/* Selector de imagen multi-fuente */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            {layoutMode !== "1"
              ? `Foto para cuadro #${activeSlot + 1}`
              : `Elige imagen (${options.length})`}
          </span>
          <label className="cursor-pointer rounded-full bg-white/15 px-3.5 py-1.5 text-xs font-semibold text-white transition active:scale-95">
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
            const active =
              layoutMode !== "1" ? gridImgs[activeSlot] === opt.url : selectedImg === opt.url;
            return (
              <button
                key={`${opt.url}-${idx}`}
                type="button"
                onClick={() => pickOptionImage(opt)}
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
            <label className="mb-1 block text-[11px] font-medium text-zinc-400">Titular línea 1</label>
            <input
              value={blanco}
              onChange={(e) => setBlanco(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#0B0E14] px-3 py-2.5 text-sm font-semibold text-white outline-none focus:border-white/40"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-medium text-zinc-400">Titular línea 2</label>
          <input
            value={amarillo}
            onChange={(e) => setAmarillo(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-[#0B0E14] px-3 py-2.5 text-sm font-semibold text-[#FFD200] outline-none focus:border-[#FFD200]/60"
          />
        </div>

        {/* Controles de estilo, alineación y colores */}
        <div className="space-y-2.5 rounded-2xl border border-white/[0.06] bg-[#0B0E14]/70 p-3">
          <span className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            Estilo, alineación y colores
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setTextShadowOn((v) => !v)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition active:scale-95 ${
                textShadowOn
                  ? "bg-[#FFD200] text-black"
                  : "border border-white/15 bg-white/5 text-zinc-300"
              }`}
            >
              Sombra (ambas)
            </button>
            <button
              type="button"
              onClick={() => setIsItalic((v) => !v)}
              className={`rounded-full px-3 py-1.5 text-xs italic transition active:scale-95 ${
                isItalic
                  ? "bg-white text-black font-bold"
                  : "border border-white/15 bg-white/5 text-zinc-300"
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
                  : "border border-white/15 bg-white/5 text-zinc-300"
              }`}
            >
              Negrita
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ["left", "Izquierda"],
                ["center", "Centro"],
                ["right", "Derecha"],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setTextAlign(val)}
                className={`rounded-full py-1.5 text-xs font-semibold transition active:scale-95 ${
                  textAlign === val
                    ? "bg-white text-black"
                    : "border border-white/10 bg-white/5 text-zinc-300"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-2 pt-1">
            <label className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5 text-[11px] text-zinc-300">
              <span>Línea 1</span>
              <input
                type="color"
                value={c1}
                onChange={(e) => setC1(e.target.value)}
                className="h-5 w-6 cursor-pointer rounded border-0 bg-transparent p-0"
              />
            </label>
            <label className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5 text-[11px] text-zinc-300">
              <span>Línea 2</span>
              <input
                type="color"
                value={c2}
                onChange={(e) => setC2(e.target.value)}
                className="h-5 w-6 cursor-pointer rounded border-0 bg-transparent p-0"
              />
            </label>
            <label className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5 text-[11px] text-zinc-300">
              <span>Badge</span>
              <input
                type="color"
                value={badgeBg}
                onChange={(e) => setBadgeBg(e.target.value)}
                className="h-5 w-6 cursor-pointer rounded border-0 bg-transparent p-0"
              />
            </label>
          </div>

          <div className="flex items-center justify-between gap-3 pt-1">
            <span className="text-xs text-zinc-400">
              Tamaño: <strong className="text-white">{fontSize === 0 ? "Auto" : `${fontSize}px`}</strong>
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setFontSize((s) => (s === 0 ? 58 : Math.max(32, s - 4)))}
                className="rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-bold text-white active:scale-95"
              >
                -
              </button>
              <button
                type="button"
                onClick={() => setFontSize((s) => (s === 0 ? 66 : Math.min(88, s + 4)))}
                className="rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-bold text-white active:scale-95"
              >
                +
              </button>
              {fontSize > 0 && (
                <button
                  type="button"
                  onClick={() => setFontSize(0)}
                  className="rounded-full border border-white/15 px-3 py-1 text-[11px] text-zinc-300 active:scale-95"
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
          className={`rounded-full border py-3 text-xs font-semibold transition ${
            saving
              ? "cursor-wait border-white/5 bg-white/5 text-zinc-500"
              : "border-white/15 bg-white/10 text-white active:scale-95"
          }`}
        >
          {saving ? "Guardando..." : "Guardar"}
        </button>
        <button
          type="button"
          onClick={copyPostText}
          className="rounded-full bg-[#FFD200] py-3 text-xs font-bold text-black shadow-md shadow-[#FFD200]/20 transition active:scale-95"
        >
          {copied ? "¡Copiado!" : "Copiar texto"}
        </button>
        <button
          type="button"
          onClick={downloadImage}
          className="rounded-full bg-[#D71919] py-3 text-xs font-bold text-white shadow-lg shadow-[#D71919]/25 transition active:scale-95"
        >
          Guardar foto
        </button>
      </div>
    </div>
  );
}
