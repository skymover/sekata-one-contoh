"use client";

import { useEffect, useState, useTransition } from "react";
import { removePushSubscription, saveNotifPref, savePushSubscription, sendTestPush } from "@/actions/push";
import type { PushEvent } from "@/lib/push-events";

type EventRow = { key: PushEvent; label: string; desc: string; on: boolean };
type Support = "cek" | "ok" | "tidak-didukung" | "ios-pasang-dulu";

function base64UrlToBytes(s: string): Uint8Array<ArrayBuffer> {
  const pad = "=".repeat((4 - (s.length % 4)) % 4);
  const raw = atob((s + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

function isIos() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
}

export function PushSection({ events, vapidKey }: { events: EventRow[]; vapidKey: string }) {
  const [support, setSupport] = useState<Support>("cek");
  const [permission, setPermission] = useState<NotificationPermission>("default");
  const [endpoint, setEndpoint] = useState<string | null>(null);
  const [prefs, setPrefs] = useState(events);
  const [msg, setMsg] = useState<{ type: "ok" | "error"; text: string } | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    // Deteksi kemampuan browser hanya bisa di client; hasilnya disimpan ke state sekali saat mount.
    const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
    if (!supported) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- sekali saat mount, butuh API browser
      setSupport(isIos() && !isStandalone() ? "ios-pasang-dulu" : "tidak-didukung");
      return;
    }
    setSupport("ok");
    setPermission(Notification.permission);
    navigator.serviceWorker.ready
      .then((reg) => reg.pushManager.getSubscription())
      .then((sub) => setEndpoint(sub?.endpoint ?? null))
      .catch(() => {});
  }, []);

  function enable() {
    setMsg(null);
    start(async () => {
      try {
        const perm = await Notification.requestPermission();
        setPermission(perm);
        if (perm !== "granted") {
          setMsg({ type: "error", text: "Izin notifikasi ditolak. Nyalakan lewat pengaturan browser/HP, lalu coba lagi." });
          return;
        }
        const reg = await navigator.serviceWorker.ready;
        const sub =
          (await reg.pushManager.getSubscription()) ??
          (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64UrlToBytes(vapidKey) }));
        const json = sub.toJSON();
        const res = await savePushSubscription({ endpoint: json.endpoint, keys: json.keys, userAgent: navigator.userAgent.slice(0, 300) });
        if (res.error) {
          setMsg({ type: "error", text: res.error });
          return;
        }
        setEndpoint(sub.endpoint);
        setMsg({ type: "ok", text: "Notifikasi aktif di perangkat ini." });
      } catch (e) {
        setMsg({ type: "error", text: `Gagal mengaktifkan: ${e instanceof Error ? e.message : String(e)}` });
      }
    });
  }

  function disable() {
    setMsg(null);
    start(async () => {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await removePushSubscription(sub.endpoint);
        await sub.unsubscribe().catch(() => {});
      }
      setEndpoint(null);
      setMsg({ type: "ok", text: "Notifikasi dimatikan di perangkat ini." });
    });
  }

  function test() {
    setMsg(null);
    start(async () => {
      const res = await sendTestPush();
      setMsg(res.error ? { type: "error", text: res.error } : { type: "ok", text: `Terkirim ke ${res.sent} perangkat.` });
    });
  }

  function toggle(key: PushEvent, on: boolean) {
    setPrefs((p) => p.map((e) => (e.key === key ? { ...e, on } : e)));
    start(async () => {
      const res = await saveNotifPref(key, on);
      if (res.error) {
        setPrefs((p) => p.map((e) => (e.key === key ? { ...e, on: !on } : e)));
        setMsg({ type: "error", text: res.error });
      }
    });
  }

  const active = Boolean(endpoint) && permission === "granted";

  return (
    <section className="space-y-4">
      <div>
        <h2 className="section-title mb-2">Notifikasi</h2>
        <p className="text-sm text-pretty text-muted">
          Kabar penting langsung ke HP atau laptop ini, walau Hub sedang ditutup. Aktifkan di tiap perangkat yang dipakai.
        </p>
      </div>

      <div className="card space-y-4 p-4">
        {support === "cek" ? (
          <p className="text-sm text-muted">Memeriksa perangkat…</p>
        ) : support === "ios-pasang-dulu" ? (
          <p className="text-sm text-pretty">
            Di iPhone, notifikasi hanya bisa setelah Hub dipasang ke Layar Utama: buka di <b>Safari</b> → tombol{" "}
            <b>Bagikan</b> → <b>Tambahkan ke Layar Utama</b>, lalu buka Hub dari ikonnya dan kembali ke halaman ini.
          </p>
        ) : support === "tidak-didukung" ? (
          <p className="text-sm text-muted">Browser ini belum mendukung notifikasi. Pakai Chrome (Android/PC) atau Safari (iPhone, dari Layar Utama).</p>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <span className={`badge ${active ? "border-done/30 bg-done/10" : "bg-bg"}`}>
              <span aria-hidden className={`h-2 w-2 rounded-full ${active ? "bg-done" : "bg-muted"}`} />
              {active ? "Aktif di perangkat ini" : permission === "denied" ? "Diblokir di browser" : "Belum aktif"}
            </span>
            {active ? (
              <>
                <button type="button" className="btn-ghost" onClick={test} disabled={pending}>
                  Kirim tes
                </button>
                <button type="button" className="btn-ghost text-red-700" onClick={disable} disabled={pending}>
                  Matikan di perangkat ini
                </button>
              </>
            ) : (
              <button type="button" className="btn-primary" onClick={enable} disabled={pending || permission === "denied"}>
                Aktifkan notifikasi
              </button>
            )}
          </div>
        )}

        {support === "ok" && permission === "denied" && (
          <p className="text-sm text-pretty text-muted">
            Notifikasi untuk Hub diblokir di browser ini. Android/PC: ketuk ikon gembok di samping alamat → Notifikasi →
            Izinkan. iPhone: Pengaturan → Notifikasi → Sekata → Izinkan Notifikasi. Lalu muat ulang halaman ini.
          </p>
        )}

        {msg && (
          <p role="status" className={`text-sm ${msg.type === "error" ? "text-red-700" : "text-done"}`}>
            {msg.text}
          </p>
        )}

        <fieldset className="space-y-1 border-t border-line pt-3">
          <legend className="eyebrow mb-1">Kabari saya kalau</legend>
          {prefs.map((e) => (
            <label key={e.key} className="check-row items-start py-1">
              <input
                type="checkbox"
                className="mt-1"
                checked={e.on}
                onChange={(ev) => toggle(e.key, ev.target.checked)}
                disabled={pending}
              />
              <span>
                <span className="font-bold">{e.label}</span>
                <span className="block text-xs text-muted">{e.desc}</span>
              </span>
            </label>
          ))}
          <p className="pt-1 text-xs text-muted">Pilihan ini berlaku untuk semua perangkat kamu.</p>
        </fieldset>
      </div>
    </section>
  );
}
