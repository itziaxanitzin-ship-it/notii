import { ImageResponse } from "next/og";
import { NextRequest } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { getSupabaseAdmin } from "@/lib/supabase";
import { getAuthenticatedUser } from "@/lib/auth";
import { isValidImageUrl } from "@/lib/validators";
import { safeFetch } from "@/lib/safe-fetch";

async function fetchImageAsDataUri(url: string): Promise<string> {
  if (!url || !isValidImageUrl(url)) return "";
  try {
    const res = await safeFetch(url, { timeoutMs: 7000 });
    if (!res.ok) return "";
    const contentType = (res.headers.get("content-type") || "image/jpeg").split(";")[0].trim();
    if (!contentType.startsWith("image/")) return "";
    const arr = new Uint8Array(await res.arrayBuffer());
    if (arr.byteLength === 0 || arr.byteLength > 5 * 1024 * 1024) return "";
    return `data:${contentType};base64,${Buffer.from(arr).toString("base64")}`;
  } catch {
    return "";
  }
}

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
  const user = await getAuthenticatedUser(req);
  if (!user) {
    return new Response("No autorizado", { status: 401 });
  }
  const sp = req.nextUrl.searchParams;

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
  const pickSafeUrl = (candidate: string | null, fallback: string) => {
    const val = candidate && allowedUrls.has(candidate) ? candidate : fallback;
    return isValidImageUrl(val) ? val : "";
  };
  const rawImageUrl = pickSafeUrl(requestedImg, post.selected_image_url || "");
  const rawLayout = sp.get("layout");
  const layout =
    rawLayout === "2" || rawLayout === "3" || rawLayout === "4" ? rawLayout : "1";
  const gridCount = Number(layout);
  const rawGridImgs =
    gridCount > 1
      ? [
          pickSafeUrl(sp.get("img1"), rawImageUrl),
          pickSafeUrl(sp.get("img2"), rawImageUrl),
          pickSafeUrl(sp.get("img3"), rawImageUrl),
          pickSafeUrl(sp.get("img4"), rawImageUrl),
        ].slice(0, gridCount)
      : [];

  const [imageUrl, ...gridImgs] = await Promise.all([
    gridCount === 1 ? fetchImageAsDataUri(rawImageUrl) : Promise.resolve(""),
    ...rawGridImgs.map((u) => fetchImageAsDataUri(u)),
  ]);

  const isHex = (v: string | null) => Boolean(v && /^#[0-9a-fA-F]{6}$/.test(v));
  const c1 = isHex(sp.get("c1")) ? sp.get("c1")! : "#FFFFFF";
  const c2 = isHex(sp.get("c2")) ? sp.get("c2")! : "#FFD200";
  const badgeBg = isHex(sp.get("badgeBg")) ? sp.get("badgeBg")! : "#D71919";

  const clamp = (val: number, min: number, max: number, def: number) =>
    Number.isFinite(val) ? Math.min(max, Math.max(min, val)) : def;

  const posX = clamp(Number(sp.get("posX") ?? 50), 0, 100, 50);
  const posY = clamp(Number(sp.get("posY") ?? 35), 0, 100, 35);
  const gridPos = [1, 2, 3, 4].map((n) => ({
    x: clamp(Number(sp.get(`p${n}x`) ?? 50), 0, 100, 50),
    y: clamp(Number(sp.get(`p${n}y`) ?? 35), 0, 100, 35),
  }));
  const zoom = clamp(Number(sp.get("zoom") ?? 1), 0.4, 2.5, 1);
  const textX = clamp(Number(sp.get("textX") ?? 6), 0, 60, 6);
  const textY = clamp(Number(sp.get("textY") ?? 72), 12, 88, 72);
  const gradPct = clamp(Number(sp.get("grad") ?? 78), 0, 100, 78);
  const gradBottom = (gradPct / 100).toFixed(2);
  const gradMid = ((gradPct * 0.55) / 100).toFixed(2);

  const rawAlign = sp.get("align");
  const textAlign = rawAlign === "center" || rawAlign === "right" ? rawAlign : "left";
  const alignItems =
    textAlign === "center" ? "center" : textAlign === "right" ? "flex-end" : "flex-start";

  const fontData = getAntonFont();
  const rawSize = Number(sp.get("size") || "0");
  const titleSize =
    Number.isFinite(rawSize) && rawSize >= 32 && rawSize <= 90
      ? Math.round(rawSize)
      : estimateFontSize(tituloBlanco, tituloAmarillo);

  const hasTextShadow = sp.get("shadow") !== "0";
  const isItalic = sp.get("italic") === "1";
  const isBold = sp.get("bold") === "1";

  const buildShadow = (color: string) => {
    const parts: string[] = [];
    if (hasTextShadow) parts.push("0px 5px 12px #000000");
    if (isBold) parts.push(`1px 0 0 ${color}, -1px 0 0 ${color}`);
    return parts.join(", ");
  };

  const line1Shadow = buildShadow(c1);
  const line2Shadow = buildShadow(c2);

  try {
    const response = new ImageResponse(
      (
        <div
          style={{
            width: "1080px",
            height: "1080px",
            display: "flex",
            position: "relative",
            backgroundColor: "#000000",
            fontFamily: "Anton",
            overflow: "hidden",
          }}
        >
          {layout === "2" ? (
            <div style={{ position: "absolute", inset: 0, width: "1080px", height: "1080px", display: "flex" }}>
              {gridImgs.map((gUrl, idx) => (
                <div key={idx} style={{ width: "540px", height: "1080px", display: "flex", overflow: "hidden", backgroundColor: "#000000" }}>
                  {gUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={gUrl} alt="" style={{ width: "540px", height: "1080px", objectFit: "cover", objectPosition: `${gridPos[idx].x}% ${gridPos[idx].y}%` }} />
                  ) : null}
                </div>
              ))}
            </div>
          ) : layout === "3" ? (
            <div style={{ position: "absolute", inset: 0, width: "1080px", height: "1080px", display: "flex" }}>
              <div style={{ width: "540px", height: "1080px", display: "flex", overflow: "hidden", backgroundColor: "#000000" }}>
                {gridImgs[0] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={gridImgs[0]} alt="" style={{ width: "540px", height: "1080px", objectFit: "cover", objectPosition: `${gridPos[0].x}% ${gridPos[0].y}%` }} />
                ) : null}
              </div>
              <div style={{ width: "540px", height: "1080px", display: "flex", flexDirection: "column" }}>
                {gridImgs.slice(1, 3).map((gUrl, idx) => (
                  <div key={idx} style={{ width: "540px", height: "540px", display: "flex", overflow: "hidden", backgroundColor: "#000000" }}>
                    {gUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={gUrl} alt="" style={{ width: "540px", height: "540px", objectFit: "cover", objectPosition: `${gridPos[idx + 1].x}% ${gridPos[idx + 1].y}%` }} />
                    ) : null}
                  </div>
                ))}
              </div>
            </div>
          ) : layout === "4" ? (
            <div
              style={{
                position: "absolute",
                inset: 0,
                width: "1080px",
                height: "1080px",
                display: "flex",
                flexWrap: "wrap",
              }}
            >
              {gridImgs.map((gUrl, idx) => (
                <div
                  key={idx}
                  style={{
                    width: "540px",
                    height: "540px",
                    display: "flex",
                    overflow: "hidden",
                    backgroundColor: "#000000",
                  }}
                >
                  {gUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={gUrl}
                      alt=""
                      style={{
                        width: "540px",
                        height: "540px",
                        objectFit: "cover",
                        objectPosition: `${gridPos[idx].x}% ${gridPos[idx].y}%`,
                      }}
                    />
                  ) : null}
                </div>
              ))}
            </div>
          ) : imageUrl ? (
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
                transform: `scale(${zoom})`,
                transformOrigin: `${posX}% ${posY}%`,
              }}
            />
          ) : null}

          {/* Degradado inferior ajustable */}
          <div
            style={{
              position: "absolute",
              inset: 0,
              background: `linear-gradient(180deg, rgba(0,0,0,0) 35%, rgba(0,0,0,${gradMid}) 68%, rgba(0,0,0,${gradBottom}) 100%)`,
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

          {/* Titular bicolor apilado (posición y alineación ajustables) */}
          <div
            style={{
              position: "absolute",
              top: `${textY}%`,
              left: `${textX}%`,
              width: "920px",
              display: "flex",
              flexDirection: "column",
              alignItems,
              gap: "6px",
            }}
          >
            <span
              style={{
                color: c1,
                fontSize: `${titleSize}px`,
                lineHeight: 1.06,
                textAlign,
                ...(isItalic ? { transform: "skewX(-10deg)" } : {}),
                ...(line1Shadow ? { textShadow: line1Shadow } : {}),
              }}
            >
              {tituloBlanco}
            </span>
            <span
              style={{
                color: c2,
                fontSize: `${titleSize}px`,
                lineHeight: 1.06,
                textAlign,
                ...(isItalic ? { transform: "skewX(-10deg)" } : {}),
                ...(line2Shadow ? { textShadow: line2Shadow } : {}),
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
