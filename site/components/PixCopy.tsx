"use client";

import { useState } from "react";

/** Copies the "Pix copia e cola" text; says so for a few seconds. */
export function PixCopy({ payload, copy, copied }: { payload: string; copy: string; copied: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="btn"
      onClick={() => {
        navigator.clipboard?.writeText(payload).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 3000);
        });
      }}
    >
      <span aria-live="polite">{done ? copied : copy}</span>
    </button>
  );
}
