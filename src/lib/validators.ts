import net from "node:net";

/**
 * Checks whether an IPv4 or IPv6 address belongs to a private, loopback, or link-local range.
 */
export function isPrivateIp(ip: string): boolean {
  const clean = ip.replace(/^\[|\]$/g, "").toLowerCase();
  if (net.isIPv6(clean)) {
    return (
      clean === "::1" ||
      clean === "::" ||
      clean.startsWith("fc") ||
      clean.startsWith("fd") ||
      clean.startsWith("fe80") ||
      clean.startsWith("::ffff:127.") ||
      clean.startsWith("::ffff:10.") ||
      clean.startsWith("::ffff:192.168.") ||
      clean.startsWith("::ffff:169.254.")
    );
  }
  if (!net.isIPv4(clean)) return false;
  const [a, b] = clean.split(".").map(Number);
  return (
    a === 10 ||
    a === 127 ||
    a === 0 ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 169 && b === 254)
  );
}

/**
 * Validates that an image URL uses HTTPS and does not point to a local/private host.
 */
export function isValidImageUrl(raw: unknown): raw is string {
  if (typeof raw !== "string") return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return false;
  try {
    const u = new URL(trimmed);
    if (u.protocol !== "https:") return false;
    const host = u.hostname.toLowerCase();
    if (!host || host === "localhost" || host.endsWith(".local") || isPrivateIp(host)) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}
