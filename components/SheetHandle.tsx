"use client";

import { useRef } from "react";
import { t } from "@/lib/i18n";

// The little bar on top of the Home sheet. Drag it down to collapse, up to expand, or just tap.
// Works with touch and mouse (pointer events). A drag shorter than 8px counts as a tap.
export function SheetHandle({ open, onChange }: { open: boolean; onChange: (open: boolean) => void }) {
  const startY = useRef<number | null>(null);
  const moved = useRef(0);

  return (
    <button
      type="button"
      aria-expanded={open}
      aria-label={open ? t.home.collapseSheet : t.home.expandSheet}
      onPointerDown={(e) => {
        startY.current = e.clientY;
        moved.current = 0;
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (startY.current !== null) moved.current = e.clientY - startY.current;
      }}
      onPointerUp={() => {
        if (startY.current === null) return;
        const dy = moved.current;
        startY.current = null;
        if (dy > 24) onChange(false);
        else if (dy < -24) onChange(true);
        else if (Math.abs(dy) < 8) onChange(!open);
      }}
      onPointerCancel={() => {
        startY.current = null;
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowDown") onChange(false);
        if (e.key === "ArrowUp") onChange(true);
      }}
      // touch-none stops the browser from scrolling or pulling to refresh instead of dragging
      className="mx-auto -mt-1 flex h-9 w-full cursor-grab touch-none items-center justify-center"
    >
      <span className="h-1 w-10 rounded-full bg-line" />
    </button>
  );
}
