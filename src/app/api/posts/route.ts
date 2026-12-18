import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";
import { createPostForCycle } from "@/lib/post-service";

export async function GET(req: NextRequest) {
  const user = await getAuthenticatedUser(req);
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const supabase = getSupabaseAdmin();
  const { data: posts, error } = await supabase
    .from("posts")
    .select("*, news_items(source_name, url, title, title_es)")
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ posts: posts || [] });
}

export async function POST(req: NextRequest) {
  const user = await getAuthenticatedUser(req);
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const newsItemId = String(body.newsItemId || "").trim();
  if (!newsItemId) {
    return NextResponse.json({ error: "Falta newsItemId" }, { status: 400 });
  }

  const post = await createPostForCycle(null, newsItemId);
  return NextResponse.json({ post });
}
