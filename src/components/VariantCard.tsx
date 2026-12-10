import Link from 'next/link';
import { startAttempt } from '@/app/actions';
import { fmtDate } from '@/lib/i18n/server';
import type { Dict } from '@/lib/i18n/dict';
import type { Locale } from '@/lib/types';
import { StarBadge } from './Star';

export type VariantRow = { id: number; number: number; level: number; publish_at: string };
type AttemptRow = { id: string; variant_id: number; finished_at: string | null; total: number | null; deadline: string };

export function VariantCard({ v, attempts, t, locale }: { v: VariantRow; attempts: AttemptRow[]; t: Dict; locale: Locale }) {
  const now = Date.now();
  const inProgress = attempts.find((a) => !a.finished_at && new Date(a.deadline).getTime() > now);
  const done = attempts.filter((a) => a.finished_at).sort((a, b) => (b.finished_at! > a.finished_at! ? 1 : -1));
  const best = done.length ? Math.max(...done.map((a) => a.total ?? 0)) : null;
  const status = inProgress ? t.status_progress : done.length ? t.status_done : t.status_new;
  const statusCls = inProgress
    ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200'
    : done.length
      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200'
      : 'bg-lav-100 text-lav-700 dark:bg-night-600 dark:text-lav-200';

  return (
    <div className="card flex items-center gap-4 p-4">
      <StarBadge n={String(v.number).padStart(2, '0')} size={58} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-lg font-bold text-lav-900 dark:text-white">{t.variant} {v.number}</h3>
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusCls}`}>{status}</span>
        </div>
        <div className="mt-0.5 text-xs text-lav-700/70 dark:text-lav-200/60">
          {t.level} {v.level} · {t.published}: {fmtDate(v.publish_at, locale)}
        </div>
        {best !== null && (
          <div className="mt-1 text-sm">
            {t.your_best}: <b className="text-lav-700 dark:text-lav-200">{best} / 100</b>
          </div>
        )}
      </div>
      <div className="flex shrink-0 flex-col gap-2">
        {inProgress ? (
          <Link href={`/test/${inProgress.id}`} className="btn-primary">{t.continue}</Link>
        ) : (
          <form action={startAttempt}>
            <input type="hidden" name="variant_id" value={v.id} />
            <button className={done.length ? 'btn-outline w-full' : 'btn-primary w-full'}>{done.length ? t.retake : t.start}</button>
          </form>
        )}
        {done[0] && (
          <Link href={`/result/${done[0].id}`} className="btn-ghost !py-1.5 text-xs">{t.view_result}</Link>
        )}
      </div>
    </div>
  );
}
