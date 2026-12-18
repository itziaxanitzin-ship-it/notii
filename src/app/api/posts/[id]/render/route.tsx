import { ImageResponse } from "next/og";
import { NextRequest } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { getSupabaseAdmin } from "@/lib/supabase";
import { getUserFromToken } from "@/lib/auth";

let cachedFont: Buffer | null = null;
function getAntonFont(): Buffer {
  if (cachedFont) return cachedFont;
  const fontPath = path.join(process.cwd(), "public", "fonts", "Anton-Regular.ttf");
  cachedFont = fs.readFileSync(fontPath);
  return cachedFont;
}

function estimateFontSize(blanco: string, amarillo: string): number {
  const maxLen = Math.max(blanco.length, amarillo.length);
  if (maxLen <= 18) return 72;
  if (maxLen <= 28) return 62;
  if (maxLen <= 38) return 52;
  return 44;
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const sp = req.nextUrl.searchParams;
  const authHeader = req.headers.get("authorization") || "";
  const token = sp.get("token") || authHeader.replace(/^Bearer\s+/i, "").trim();
  const user = await getUserFromToken(token);
  if (!user) {
    return new Response("No autorizado", { status: 401 });
  }

  const { id } = await context.params;
  const supabase = getSupabaseAdmin();

  const { data: post } = await supabase
    .from("posts")
    .select("badge, titulo_blanco, titulo_amarillo, selected_image_url, image_options_json")
    .eq("id", id)
    .single();

  if (!post) {
    return new Response("Post no encontrado", { status: 404 });
  }

  const badge = (sp.get("badge") || post.badge || "NOTICIA").toUpperCase();
  const tituloBlanco = (sp.get("blanco") || post.titulo_blanco || "").toUpperCase();
  const tituloAmarillo = (sp.get("amarillo") || post.titulo_amarillo || "").toUpperCase();

  // Validar que img solo use URLs https:// guardadas en el propio post (evita SSRF)
  const allowedUrls = new Set<string>();
  if (post.selected_image_url) allowedUrls.add(post.selected_image_url);
  if (Array.isArray(post.image_options_json)) {
    for (const opt of post.image_options_json as Array<{ url?: string }>) {
      if (opt?.url) allowedUrls.add(opt.url);
    }
  }
  const requestedImg = sp.get("img") || "";
  const candidateImg = requestedImg && allowedUrls.has(requestedImg)
    ? requestedImg
    : post.selected_image_url || "";
  const imageUrl = candidateImg.startsWith("https://") ? candidateImg : "";

  const isHex = (v: string | null) => Boolean(v && /^#[0-9a-fA-F]{6}$/.test(v));
  const c1 = isHex(sp.get("c1")) ? sp.get("c1")! : "#FFFFFF";
  const c2 = isHex(sp.get("c2")) ? sp.get("c2")! : "#FFD200";
  const badgeBg = isHex(sp.get("badgeBg")) ? sp.get("badgeBg")! : "#D71919";

  const clamp = (val: number, min: number, max: number, def: number) =>
    Number.isFinite(val) ? Math.min(max, Math.max(min, val)) : def;

  const posX = clamp(Number(sp.get("posX") ?? 50), 0, 100, 50);
  const posY = clamp(Number(sp.get("posY") ?? 35), 0, 100, 35);
  const zoom = clamp(Number(sp.get("zoom") ?? 1), 1, 2.5, 1);
  const textX = clamp(Number(sp.get("textX") ?? 6), 0, 60, 6);
  const textY = clamp(Number(sp.get("textY") ?? 72), 12, 88, 72);

  const fontData = getAntonFont();
  const rawSize = Number(sp.get("size") || "0");
  const titleSize =
    Number.isFinite(rawSize) && rawSize >= 32 && rawSize <= 90
      ? Math.round(rawSize)
      : estimateFontSize(tituloBlanco, tituloAmarillo);

  const hasYellowShadow = sp.get("shadow") !== "0";
  const isItalic = sp.get("italic") === "1";
  const isBold = sp.get("bold") === "1";

  const yellowShadowParts: string[] = [];
  if (hasYellowShadow) yellowShadowParts.push("0px 5px 12px #000000");
  if (isBold) yellowShadowParts.push(`1px 0 0 ${c2}, -1px 0 0 ${c2}`);

  const whiteShadow = isBold ? `1px 0 0 ${c1}, -1px 0 0 ${c1}` : "";

  try {
    const response = new ImageResponse(
      (
        <div
          style={{
            width: "1080px",
            height: "1080px",
            display: "flex",
            position: "relative",
            backgroundColor: "#12161E",
            fontFamily: "Anton",
            overflow: "hidden",
          }}
        >
          {imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={imageUrl}
              alt=""
              style={{
                position: "absolute",
                inset: 0,
                width: "1080px",
                height: "1080px",
                objectFit: "cover",
                objectPosition: `${posX}% ${posY}%`,
                transform: zoom > 1 ? `scale(${zoom})` : "scale(1)",
                transformOrigin: `${posX}% ${posY}%`,
              }}
            />
          ) : null}

          {/* Degradado inferior para legibilidad */}
          <div
            style={{
              position: "absolute",
              inset: 0,
              background:
                "linear-gradient(180deg, rgba(0,0,0,0) 40%, rgba(0,0,0,0.45) 70%, rgba(0,0,0,0.78) 100%)",
            }}
          />

          {/* Badge superior */}
          <div
            style={{
              position: "absolute",
              top: "65px",
              left: "65px",
              backgroundColor: badgeBg,
              padding: "8px 20px",
              display: "flex",
              alignItems: "center",
            }}
          >
            <span
              style={{
                color: "#FFFFFF",
                fontSize: "32px",
                letterSpacing: "0.02em",
                lineHeight: 1.1,
              }}
            >
              {badge}
            </span>
          </div>

          {/* Titular bicolor apilado (posición ajustable) */}
          <div
            style={{
              position: "absolute",
              top: `${textY}%`,
              left: `${textX}%`,
              width: "920px",
              display: "flex",
              flexDirection: "column",
              gap: "6px",
            }}
          >
            <span
              style={{
                color: c1,
                fontSize: `${titleSize}px`,
                lineHeight: 1.06,
                ...(isItalic ? { transform: "skewX(-10deg)" } : {}),
                ...(whiteShadow ? { textShadow: whiteShadow } : {}),
              }}
            >
              {tituloBlanco}
            </span>
            <span
              style={{
                color: c2,
                fontSize: `${titleSize}px`,
                lineHeight: 1.06,
                ...(isItalic ? { transform: "skewX(-10deg)" } : {}),
                ...(yellowShadowParts.length > 0
                  ? { textShadow: yellowShadowParts.join(", ") }
                  : {}),
              }}
            >
              {tituloAmarillo}
            </span>
          </div>

          {/* Barra decorativa inferior */}
          <div
            style={{
              position: "absolute",
              top: "1015px",
              left: "65px",
              width: "155px",
              height: "12px",
              backgroundColor: badgeBg,
            }}
          />
        </div>
      ),
      {
        width: 1080,
        height: 1080,
        fonts: [
          {
            name: "Anton",
            data: fontData,
            style: "normal",
            weight: 400,
          },
        ],
      }
    );

    if (sp.get("download") === "1") {
      response.headers.set("Content-Disposition", `attachment; filename="notii-post-${id}.png"`);
    }

    return response;
  } catch (err) {
    console.error("Error renderizando imagen 1080x1080:", err);
    return new Response("Error al renderizar imagen", { status: 500 });
  }
}
