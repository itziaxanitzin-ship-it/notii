"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

const emptySubscribe = () => () => {};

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
  const supported = useSyncExternalStore(
    emptySubscribe,
    () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window,
    () => false
  );
  const isStandalone = useSyncExternalStore(
    emptySubscribe,
    () =>
      window.matchMedia("(display-mode: standalone)").matches ||
      Boolean((window.navigator as unknown as { standalone?: boolean }).standalone),
    () => true
  );
  const [permission, setPermission] = useState<NotificationPermission>(() =>
    typeof window !== "undefined" && "Notification" in window ? Notification.permission : "default"
  );
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");

  useEffect(() => {
    if (supported) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, [supported]);

  async function subscribe() {
    const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    if (!vapidKey) {
      setStatusMsg("Falta NEXT_PUBLIC_VAPID_PUBLIC_KEY en Vercel.");
      return;
    }

    setBusy(true);
    setStatusMsg("");
    try {
      const perm = await Notification.requestPermission();
      setPermission(perm);
      if (perm !== "granted") {
        setStatusMsg("Permiso denegado en Ajustes de iOS.");
        return;
      }

      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidKey) as unknown as BufferSource,
        });
      }

      const resp = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify(sub.toJSON()),
      });

      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(data.error || "No se pudo guardar en Supabase.");
      setStatusMsg("Dispositivo vinculado. Pulsa 'Probar' para verificar.");
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Error activando push.");
    } finally {
      setBusy(false);
    }
  }

  async function sendTestAlert() {
    setTesting(true);
    setStatusMsg("");
    try {
      const resp = await fetch("/api/push/test", {
        method: "POST",
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(data.error || "No se pudo enviar la prueba.");
      setStatusMsg(`Enviada (${data.sent} dispositivo(s)).`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Error enviando prueba.");
    } finally {
      setTesting(false);
    }
  }

  if (!isStandalone) {
    return (
      <div className="rounded-2xl border border-yellow-500/40 bg-yellow-500/10 p-3 text-xs text-yellow-200">
        Para recibir alertas en iOS, abre en Safari → <strong>Compartir</strong> →{" "}
        <strong>Añadir a pantalla de inicio</strong> y ábrela desde el ícono.
      </div>
    );
  }

  if (!supported) {
    return null;
  }

  if (permission === "granted") {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/[0.08] bg-[#141923] px-3.5 py-2.5 text-xs">
        <div className="min-w-0 flex-1">
          <span className="font-semibold text-emerald-400">Alertas iOS activas</span>
          {statusMsg && <p className="mt-0.5 text-[11px] text-zinc-300">{statusMsg}</p>}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={subscribe}
            disabled={busy}
            className="rounded-full border border-white/10 bg-white/[0.06] px-2.5 py-1 text-[11px] font-medium text-zinc-300 transition active:scale-95 disabled:opacity-50"
          >
            {busy ? "..." : "Re-vincular"}
          </button>
          <button
            type="button"
            onClick={sendTestAlert}
            disabled={testing}
            className="rounded-full bg-[#FFD200] px-2.5 py-1 text-[11px] font-bold text-black transition active:scale-95 disabled:opacity-50"
          >
            {testing ? "..." : "Probar"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#141923] p-3.5">
      <div className="text-xs text-zinc-300">
        <p className="font-semibold text-white">Alertas cada hora en iOS</p>
        <p className="text-zinc-400">Recibe aviso cuando abra la ventana de 10 min.</p>
        {statusMsg && <p className="mt-1 text-amber-300">{statusMsg}</p>}
      </div>
      <button
        type="button"
        onClick={subscribe}
        disabled={busy}
        className="shrink-0 rounded-xl bg-[#D71919] px-3.5 py-2 text-xs font-bold text-white transition active:scale-95 disabled:opacity-50"
      >
        {busy ? "Activando..." : "Activar"}
      </button>
    </div>
  );
}
