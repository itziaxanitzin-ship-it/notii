import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";

export async function POST(req: NextRequest) {
  const user = await getAuthenticatedUser(req);
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const formData = await req.formData();
  const file = formData.get("file") as File | null;
  const postId = String(formData.get("postId") || "").trim();

  if (!file || !postId) {
    return NextResponse.json({ error: "Falta file o postId" }, { status: 400 });
  }

  const MAX_BYTES = 5 * 1024 * 1024; // 5 MB
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "La imagen supera el límite de 5 MB." }, { status: 400 });
  }

  const ALLOWED_TYPES: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
  };
  const safeExt = ALLOWED_TYPES[file.type];
  if (!safeExt) {
    return NextResponse.json(
      { error: "Formato no permitido. Usa JPG, PNG o WebP." },
      { status: 400 }
    );
  }

  const supabase = getSupabaseAdmin();
  const filePath = `uploads/${postId}-${Date.now()}.${safeExt}`;
  const buffer = Buffer.from(await file.arrayBuffer());

  const { error: uploadErr } = await supabase.storage
    .from("post-images")
    .upload(filePath, buffer, {
      contentType: file.type,
      upsert: true,
    });

  if (uploadErr) {
    return NextResponse.json({ error: uploadErr.message }, { status: 500 });
  }

  const { data: publicData } = supabase.storage.from("post-images").getPublicUrl(filePath);
  const publicUrl = publicData.publicUrl;

  const { data: existingPost } = await supabase
    .from("posts")
    .select("image_options_json")
    .eq("id", postId)
    .single();

  const currentOptions = Array.isArray(existingPost?.image_options_json)
    ? existingPost.image_options_json
    : [];

  const updatedOptions = [
    { source: "user_upload", url: publicUrl, label: "Subida por ti" },
    ...currentOptions,
  ];

  const { data: updatedPost, error: updateErr } = await supabase
    .from("posts")
    .update({
      selected_image_url: publicUrl,
      image_source: "user_upload",
      image_options_json: updatedOptions,
    })
    .eq("id", postId)
    .select("*")
    .single();

  if (updateErr) {
    return NextResponse.json({ error: updateErr.message }, { status: 500 });
  }

  return NextResponse.json({ post: updatedPost, url: publicUrl });
}
