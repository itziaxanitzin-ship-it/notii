import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";

export async function POST(req: NextRequest) {
  const user = await getAuthenticatedUser(req);
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const target = body.target === "post" ? "post" : "all";
  if (target !== "post" && body.confirm !== "BORRAR TODO") {
    return NextResponse.json(
      { error: "Falta confirmación explícita: envía confirm: 'BORRAR TODO'." },
      { status: 400 }
    );
  }
  const supabase = getSupabaseAdmin();

  if (target === "post") {
    const id = String(body.id || "").trim();
    if (!id) return NextResponse.json({ error: "Falta id del post" }, { status: 400 });

    const { error } = await supabase.from("posts").delete().eq("id", id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, deleted: "post" });
  }

  // Limpiar noticias, ciclos, candidatos, resúmenes y posts de prueba
  await supabase.from("posts").delete().neq("id", "00000000-0000-0000-0000-000000000000");
  await supabase.from("cycle_candidates").delete().neq("id", "00000000-0000-0000-0000-000000000000");
  await supabase.from("hourly_cycles").delete().neq("id", "00000000-0000-0000-0000-000000000000");
  await supabase.from("daily_summaries").delete().neq("id", "00000000-0000-0000-0000-000000000000");
  await supabase.from("news_items").delete().neq("id", "00000000-0000-0000-0000-000000000000");

  return NextResponse.json({ ok: true, deleted: "all" });
}
