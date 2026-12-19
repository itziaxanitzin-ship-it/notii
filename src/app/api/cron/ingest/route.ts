import { NextRequest, NextResponse } from "next/server";
import { verifyCronSecret } from "@/lib/auth";
import { ingestRssFeedsOnly } from "@/lib/rss-fetcher";

export async function POST(req: NextRequest) {
  if (!verifyCronSecret(req)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const result = await ingestRssFeedsOnly(24);
  return NextResponse.json({ ok: true, ...result });
}

export { POST as GET };
