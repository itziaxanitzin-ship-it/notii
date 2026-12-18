import dns from "node:dns/promises";
import { isPrivateIp } from "./validators";

const DEFAULT_MAX_BYTES = 1_500_000; // 1.5 MB

/**
 * Fetches an external HTTPS URL while blocking private/loopback IPs and revalidating redirects.
 */
export async function safeFetch(
  rawUrl: string,
  options?: { headers?: Record<string, string>; maxRedirects?: number; timeoutMs?: number }
): Promise<Response> {
  const maxRedirects = options?.maxRedirects ?? 3;
  const timeoutMs = options?.timeoutMs ?? 6000;

  const url = new URL(rawUrl);
  if (url.protocol !== "https:") {
    throw new Error("Solo se permiten URLs HTTPS.");
  }

  const host = url.hostname.toLowerCase();
  if (!host || host === "localhost" || host.endsWith(".local") || isPrivateIp(host)) {
    throw new Error("Host no permitido.");
  }

  const addrs = await dns.lookup(host, { all: true });
  if (addrs.length === 0 || addrs.some((a) => isPrivateIp(a.address))) {
    throw new Error("IP de destino no permitida.");
  }

  const res = await fetch(url.toString(), {
    headers: options?.headers,
    redirect: "manual",
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (res.status >= 300 && res.status < 400) {
    const next = res.headers.get("location");
    if (!next || maxRedirects <= 0) {
      throw new Error("Demasiadas redirecciones.");
    }
    const nextUrl = new URL(next, url).toString();
    return safeFetch(nextUrl, {
      ...options,
      maxRedirects: maxRedirects - 1,
    });
  }

  return res;
}

/**
 * Reads a Response body as UTF-8 text up to maxBytes to prevent memory exhaustion.
 */
export async function readTextWithLimit(
  res: Response,
  maxBytes = DEFAULT_MAX_BYTES
): Promise<string> {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > maxBytes) {
        const excess = total - maxBytes;
        chunks.push(value.subarray(0, value.byteLength - excess));
        await reader.cancel().catch(() => {});
        break;
      }
      chunks.push(value);
    }
  }

  const merged = new Uint8Array(Math.min(total, maxBytes));
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder("utf-8", { fatal: false }).decode(merged);
}
