import { cleanTrackingUrl } from "./filters";

const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

function isGoogleHost(urlStr: string): boolean {
  try {
    const host = new URL(urlStr).hostname.toLowerCase();
    return (
      host.includes("google.") ||
      host.includes("gstatic.com") ||
      host.includes("googleapis.com") ||
      host.includes("w3.org")
    );
  } catch {
    return true;
  }
}

function tryDecodeGoogleToken(articleUrl: string): string | null {
  try {
    const u = new URL(articleUrl);
    const parts = u.pathname.split("/").filter(Boolean);
    const token = parts[parts.length - 1];
    if (!token || token.length < 16) return null;

    const decoded = Buffer.from(token.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("latin1");
    const match = decoded.match(/https?:\/\/[a-z0-9.-]+\.[a-z]{2,}[^\x00-\x20"'<>]+/i);
    if (match && !isGoogleHost(match[0])) {
      return cleanTrackingUrl(match[0]);
    }
  } catch {
    // ignore
  }
  return null;
}

/**
 * Intenta resolver un enlace intermedio de Google News hacia la URL real del medio.
 * Si no es posible, devuelve la URL original sin lanzar errores.
 */
export async function resolveGoogleNewsUrl(rawUrl: string): Promise<string> {
  if (!rawUrl || !rawUrl.includes("news.google.com")) {
    return rawUrl;
  }

  const fromToken = tryDecodeGoogleToken(rawUrl);
  if (fromToken) return fromToken;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const resp = await fetch(rawUrl, {
      headers: { "User-Agent": BROWSER_UA },
      redirect: "follow",
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (resp.url && !isGoogleHost(resp.url)) {
      return cleanTrackingUrl(resp.url);
    }

    if (resp.ok) {
      const html = await resp.text();
      const attrMatch = html.match(/data-n-au=["'](https?:\/\/[^"']+)["']/i);
      if (attrMatch?.[1] && !isGoogleHost(attrMatch[1])) {
        return cleanTrackingUrl(attrMatch[1]);
      }

      const links = html.match(/https?:\/\/[^\s"'<>\\]+/gi) || [];
      for (const candidate of links) {
        if (!isGoogleHost(candidate)) {
          return cleanTrackingUrl(candidate);
        }
      }
    }
  } catch {
    // Fallback silencioso al enlace original de Google News
  }

  return rawUrl;
}
