import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";
import { isValidImageUrl } from "@/lib/validators";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getAuthenticatedUser(req);
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const { id } = await context.params;
  const body = await req.json().catch(() => ({}));

  const allowedFields = [
    "badge",
    "titulo_blanco",
    "titulo_amarillo",
    "post_copy",
    "hashtags",
    "selected_image_url",
    "image_source",
    "is_copied",
  ];

  const updates: Record<string, unknown> = {};
  for (const key of allowedFields) {
    if (key in body) updates[key] = body[key];
  }

  if (
    "selected_image_url" in updates &&
    updates.selected_image_url !== null &&
    updates.selected_image_url !== "" &&
    !isValidImageUrl(updates.selected_image_url)
  ) {
    return NextResponse.json(
      { error: "URL de imagen no permitida. Debe ser HTTPS pública." },
      { status: 400 }
    );
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "Sin campos para actualizar" }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  const { data: post, error } = await supabase
    .from("posts")
    .update(updates)
    .eq("id", id)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ post });
}
