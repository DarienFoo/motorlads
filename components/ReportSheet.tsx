"use client";

import { useState } from "react";
import { Sheet } from "@/components/Sheet";
import { createClient } from "@/lib/supabase/client";
import { REPORT_REASONS, type ReportReason } from "@/lib/social";
import { t } from "@/lib/i18n";

// "Why are you reporting this?" Reports go to a table the team reads. The reported person is never told.
export function ReportSheet({
  type,
  id,
  title,
  onClose,
}: {
  type: "user" | "ride" | "convoy" | "message";
  id: string;
  title: string;
  onClose: () => void;
}) {
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    if (!reason) {
      setError(t.report.pickReason);
      return;
    }
    setBusy(true);
    setError(null);
    const { error: err } = await createClient().rpc("report_content", {
      p_type: type,
      p_id: id,
      p_reason: reason,
      p_details: details.trim() || null,
    });
    setBusy(false);
    if (err) {
      console.error("report_content failed", err);
      setError(err.code === "54000" ? t.report.tooMany : `${t.report.failed} (${err.code || err.message})`);
      return;
    }
    setDone(true);
  }

  return (
    <Sheet label={title} onClose={onClose}>
      <h2 className="font-display text-2xl font-extrabold" style={{ fontStretch: "112%" }}>
        {title}
      </h2>
      {done ? (
        <>
          <p role="status" className="mt-2 text-[15px] leading-[22px]">
            {t.report.thanks}
          </p>
          <button
            type="button"
            onClick={onClose}
            className="mt-5 flex h-14 w-full items-center justify-center rounded-2xl bg-accent text-base font-bold text-on-accent active:scale-[0.98]"
          >
            {t.report.done}
          </button>
        </>
      ) : (
        <>
          <p className="mt-1.5 text-sm leading-[21px] text-muted">{t.report.body}</p>
          <div role="radiogroup" aria-label={title} className="mt-3 flex flex-col">
            {REPORT_REASONS.map((r) => (
              <button
                key={r}
                type="button"
                role="radio"
                aria-checked={reason === r}
                onClick={() => {
                  setReason(r);
                  setError(null);
                }}
                className="flex min-h-12 items-center gap-3 border-t border-line py-2.5 text-left text-[15px] font-semibold"
              >
                <span
                  aria-hidden
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                    reason === r ? "border-accent" : "border-line"
                  }`}
                >
                  {reason === r && <span className="h-2.5 w-2.5 rounded-full bg-accent" />}
                </span>
                {t.report.reasons[r]}
              </button>
            ))}
          </div>
          <label htmlFor="report-details" className="mt-3 block text-[11px] font-bold uppercase tracking-[0.06em] text-muted">
            {t.report.detailsLabel}
          </label>
          <textarea
            id="report-details"
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            rows={2}
            maxLength={500}
            className="mt-1 block w-full resize-none rounded-xl border-[1.5px] border-line bg-transparent px-3 py-2 text-base outline-none"
          />
          {error && (
            <p role="alert" className="mt-2 text-sm font-semibold text-danger">
              {error}
            </p>
          )}
          <div className="mt-4 flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex h-14 flex-1 items-center justify-center rounded-2xl border-[1.5px] border-line text-base font-bold active:scale-[0.98]"
            >
              {t.report.cancel}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={send}
              className="flex h-14 flex-[1.4] items-center justify-center rounded-2xl bg-accent text-base font-bold text-on-accent active:scale-[0.98] disabled:opacity-60"
            >
              {busy ? t.report.sending : t.report.send}
            </button>
          </div>
        </>
      )}
    </Sheet>
  );
}
