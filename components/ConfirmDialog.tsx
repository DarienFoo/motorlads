"use client";

// A small confirm box for steps that can't be undone.
export function ConfirmDialog({
  title,
  body,
  confirmLabel,
  cancelLabel,
  busy,
  error,
  onConfirm,
  onCancel,
}: {
  title: string;
  body: string;
  confirmLabel: string;
  cancelLabel: string;
  busy: boolean;
  error?: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-6" style={{ background: "var(--scrim)" }}>
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby="confirm-body"
        className="flex w-full max-w-sm flex-col gap-3 rounded-3xl bg-surface p-6 text-surface-fg"
      >
        <h2 id="confirm-title" className="font-display text-[22px] font-extrabold leading-[26px]" style={{ fontStretch: "112%" }}>
          {title}
        </h2>
        <p id="confirm-body" className="text-sm leading-[21px] text-surface-muted">
          {body}
        </p>
        {error && (
          <p role="alert" className="text-sm font-semibold text-danger">
            {error}
          </p>
        )}
        <div className="mt-2 flex gap-2.5">
          <button
            type="button"
            autoFocus
            disabled={busy}
            onClick={onCancel}
            className="h-14 flex-1 rounded-2xl border-[1.5px] border-line text-base font-bold"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className="h-14 flex-1 rounded-2xl bg-danger text-base font-bold text-white disabled:opacity-60"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
