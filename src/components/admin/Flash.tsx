/** Әрекеттен кейінгі хабарлама (?msg=... немесе ?err=...) */
export function Flash({ msg, err }: { msg?: string; err?: string }) {
  if (!msg && !err) return null;
  return (
    <p className={`rounded-xl p-3 text-sm ${err ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200' : 'bg-lav-100 dark:bg-night-700'}`}>
      {err ?? msg}
    </p>
  );
}
