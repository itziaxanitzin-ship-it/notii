"use client";

import { useEffect, useState } from "react";

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function PushManager({ accessToken }: { accessToken: string }) {
  const [supported, setSupported] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission>("default");
  const [isStandalone, setIsStandalone] = useState(true);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");

  useEffect(() => {
    const hasPush = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
    setSupported(hasPush);
    if (hasPush) {
      setPermission(Notification.permission);
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      Boolean((window.navigator as unknown as { standalone?: boolean }).standalone);
    setIsStandalone(standalone);
  }, []);

  async function subscribe() {
    const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    if (!vapidKey) {
      setStatusMsg("Falta NEXT_PUBLIC_VAPID_PUBLIC_KEY en el servidor.");
      return;
    }

    setBusy(true);
    setStatusMsg("");
    try {
      const perm = await Notification.requestPermission();
      setPermission(perm);
      if (perm !== "granted") {
        setStatusMsg("Permiso de notificaciones denegado.");
        return;
      }

      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey) as unknown as BufferSource,
      });

      const resp = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify(sub.toJSON()),
      });

      if (!resp.ok) throw new Error("No se pudo guardar la suscripción.");
      setStatusMsg("Notificaciones activadas en este dispositivo.");
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Error activando push.");
    } finally {
      setBusy(false);
    }
  }

  if (!isStandalone) {
    return (
      <div className="rounded-xl border border-yellow-500/40 bg-yellow-500/10 p-3 text-xs text-yellow-200">
        Para recibir alertas en iOS cada hora, toca <strong>Compartir</strong> en Safari y elige{" "}
        <strong>Añadir a pantalla de inicio</strong>.
      </div>
    );
  }

  if (!supported || permission === "granted") {
    return statusMsg ? <p className="text-xs text-emerald-400">{statusMsg}</p> : null;
  }

  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 p-3">
      <div className="text-xs text-zinc-300">
        <p className="font-semibold text-white">Alertas cada hora en iOS</p>
        <p className="text-zinc-400">Recibe aviso cuando abra la ventana de 10 min.</p>
        {statusMsg && <p className="mt-1 text-amber-300">{statusMsg}</p>}
      </div>
      <button
        onClick={subscribe}
        disabled={busy}
        className="shrink-0 rounded-lg bg-[#D71919] px-3 py-2 text-xs font-bold text-white disabled:opacity-50"
      >
        {busy ? "Activando..." : "Activar"}
      </button>
    </div>
  );
}
