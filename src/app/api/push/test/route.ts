import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { sendPushToAll } from "@/lib/push";

export async function POST(req: NextRequest) {
  const user = await getAuthenticatedUser(req);
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const hasVapid = Boolean(
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() &&
      process.env.VAPID_PRIVATE_KEY?.trim()
  );

  if (!hasVapid) {
    return NextResponse.json(
      { error: "Faltan llaves VAPID en las variables de entorno de Vercel." },
      { status: 500 }
    );
  }

  const result = await sendPushToAll({
    title: "Alerta de prueba — Notii",
    body: "¡Tus notificaciones en iPhone están funcionando correctamente!",
    url: "/?tab=ciclo",
  });

  if (result.sent === 0 && result.failed === 0) {
    return NextResponse.json(
      { error: "No hay ningún dispositivo guardado en Supabase. Pulsa 'Re-vincular' primero." },
      { status: 404 }
    );
  }

  return NextResponse.json({ ok: true, ...result });
}
