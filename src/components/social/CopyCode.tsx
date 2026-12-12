'use client';

import { useState } from 'react';

export function CopyCode({ code, copy, copied }: { code: string; copy: string; copied: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="flex items-center gap-3">
      <span className="rounded-xl bg-lav-100 px-4 py-2 font-mono text-2xl font-bold tracking-[0.3em] text-lav-700 dark:bg-night-700 dark:text-lav-100">{code}</span>
      <button
        type="button"
        className="btn-outline !py-2"
        onClick={async () => {
          await navigator.clipboard?.writeText(code).catch(() => {});
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        }}
      >
        {done ? `✓ ${copied}` : copy}
      </button>
    </div>
  );
}
