import { NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { getSupabaseAdmin } from "./supabase";

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export function verifyCronSecret(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const authHeader = (req.headers.get("authorization") || "").trim();
  if (safeEqual(authHeader, `Bearer ${secret}`)) return true;
  const querySecret = (req.nextUrl.searchParams.get("secret") || "").trim();
  return Boolean(querySecret) && safeEqual(querySecret, secret);
}

export async function getUserFromToken(token: string) {
  const cleanToken = token.trim();
  if (!cleanToken) return null;

  const allowed = (process.env.ALLOWED_USER_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  // Fail-closed: si no hay correos configurados en ALLOWED_USER_EMAILS, nadie entra
  if (allowed.length === 0) {
    console.warn("ALLOWED_USER_EMAILS vacío: acceso bloqueado por seguridad.");
    return null;
  }

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.auth.getUser(cleanToken);
  if (error || !data.user) return null;

  if (!allowed.includes((data.user.email || "").toLowerCase())) {
    return null;
  }

  return data.user;
}

export async function getAuthenticatedUser(req: NextRequest) {
  const authHeader = req.headers.get("authorization") || "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  return getUserFromToken(token);
}
