"use client";

import { useState } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { t } from "@/lib/i18n";

const field = "block w-full rounded-[14px] bg-surface px-4 py-3 text-base text-surface-fg outline-none placeholder:text-surface-muted";
const label = "mb-1 mt-3 block text-xs font-bold uppercase tracking-[0.06em] text-muted";

// Send a notification to everyone (or just to yourself first). Team only; the server checks too.
export function AdminPush({ configured, devices }: { configured: boolean; devices: number }) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [keys, setKeys] = useState<{ publicKey: string; privateKey: string } | null>(null);

  async function send(mode: "test" | "all") {
    setBusy(true);
    setNote(null);
    setError(null);
    const res = await fetch("/api/admin/push", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, body, url, mode }),
    });
    const json = (await res.json().catch(() => ({}))) as { sent?: number; error?: string };
    setBusy(false);
    setConfirming(false);
    if (!res.ok) {
      setError(json.error === "too_many" ? t.admin.tooMany : t.admin.failed);
      return;
    }
    setNote(mode === "test" ? t.admin.testDone : t.admin.sent(json.sent ?? 0));
  }

  async function generate() {
    setBusy(true);
    const res = await fetch("/api/admin/vapid", { method: "POST" });
    setBusy(false);
    if (res.ok) setKeys(await res.json());
    else setError(t.admin.failed);
  }

  const ready = title.trim().length > 0 && body.trim().length > 0;
  return (
    <div>
      <p className="text-[13px] leading-[19px] text-muted">{t.admin.hint}</p>
      <p className="mt-2 text-sm font-semibold">{t.admin.subscribers(devices)}</p>

      {!configured && (
        <div className="mt-4 rounded-[18px] bg-surface p-4 text-surface-fg">
          <p className="text-[15px] font-semibold">{t.admin.notConfigured}</p>
          <button
            type="button"
            disabled={busy}
            onClick={generate}
            className="mt-3 flex h-11 items-center rounded-xl bg-accent px-4 text-sm font-bold text-on-accent disabled:opacity-60"
          >
            {t.admin.generate}
          </button>
          {keys && (
            <div className="mt-3 text-[13px]">
              <p className="font-semibold">{t.admin.generated}</p>
              <p className="mt-2 font-bold">{t.admin.publicKeyName}</p>
              <code className="block break-all rounded-lg bg-black/10 p-2">{keys.publicKey}</code>
              <p className="mt-2 font-bold">{t.admin.privateKeyName}</p>
              <code className="block break-all rounded-lg bg-black/10 p-2">{keys.privateKey}</code>
            </div>
          )}
        </div>
      )}

      {configured && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (ready) setConfirming(true);
          }}
        >
          <label htmlFor="adm-title" className={label}>
            {t.admin.titleLabel}
          </label>
          <input id="adm-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} className={field} />
          <label htmlFor="adm-body" className={label}>
            {t.admin.bodyLabel}
          </label>
          <textarea id="adm-body" value={body} onChange={(e) => setBody(e.target.value)} maxLength={180} rows={3} className={`${field} resize-none`} />
          <label htmlFor="adm-url" className={label}>
            {t.admin.urlLabel}
          </label>
          <input id="adm-url" value={url} onChange={(e) => setUrl(e.target.value)} maxLength={200} placeholder="/rides" className={field} />

          {error && (
            <p role="alert" className="mt-3 text-sm font-semibold text-danger">
              {error}
            </p>
          )}
          {note && (
            <p role="status" className="mt-3 text-sm font-semibold">
              {note}
            </p>
          )}
          <div className="mt-4 flex gap-3">
            <button
              type="button"
              disabled={busy || !ready}
              onClick={() => send("test")}
              className="flex h-14 flex-1 items-center justify-center rounded-2xl border-[1.5px] border-line text-base font-bold active:scale-[0.98] disabled:opacity-50"
            >
              {t.admin.sendTest}
            </button>
            <button
              type="submit"
              disabled={busy || !ready}
              className="flex h-14 flex-1 items-center justify-center rounded-2xl bg-accent text-base font-bold text-on-accent active:scale-[0.98] disabled:opacity-50"
            >
              {busy ? t.admin.sending : t.admin.send}
            </button>
          </div>
        </form>
      )}

      {confirming && (
        <ConfirmDialog
          title={title}
          body={t.admin.confirm(devices)}
          confirmLabel={busy ? t.admin.sending : t.admin.send}
          cancelLabel={t.convoy.cancel}
          busy={busy}
          error={error}
          onConfirm={() => send("all")}
          onCancel={() => setConfirming(false)}
        />
      )}
    </div>
  );
}
