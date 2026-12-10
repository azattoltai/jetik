import { requireProfile } from '@/lib/auth';
import { getDict } from '@/lib/i18n/server';
import { startPractice } from '@/app/actions';
import { Star } from '@/components/Star';
import type { Subject } from '@/lib/types';

export const dynamic = 'force-dynamic';

type Row = { subject: Subject; topic: string; earned: number; max_total: number; pct: number | null; seen: number };

function barColor(p: number | null) {
  if (p === null) return 'bg-lav-200 dark:bg-night-600';
  if (p < 50) return 'bg-rose-400';
  if (p < 80) return 'bg-amber-400';
  return 'bg-emerald-500';
}

export default async function PracticePage(props: { searchParams: Promise<{ error?: string }> }) {
  const searchParams = await props.searchParams;
  const { supabase } = await requireProfile();
  const { t } = await getDict();
  const { data } = await supabase.rpc('topic_stats');
  const rows = (data as Row[]) ?? [];
  const weak = rows.filter((r) => r.pct !== null && r.pct < 80).sort((a, b) => (a.pct ?? 0) - (b.pct ?? 0)).slice(0, 4);

  return (
    <div className="space-y-8">
      <div>
        <span className="label-bar">{t.nav_practice}</span>
        <h1 className="mt-3 text-3xl font-bold text-lav-900 dark:text-white">{t.practice_title}</h1>
        <p className="mt-1 text-sm text-lav-800/70 dark:text-lav-200/70">{t.practice_sub}</p>
        {searchParams.error && <p className="mt-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">{searchParams.error}</p>}
      </div>

      <section className="card relative overflow-hidden p-6">
        <Star size={180} points={16} inner={0.55} className="pointer-events-none absolute -right-12 -top-12 text-rose-100 dark:text-night-700" />
        <div className="relative">
          <span className="label-bar !bg-rose-500">{t.weak_topics}</span>
          {weak.length === 0 ? (
            <p className="mt-4 text-sm text-lav-700 dark:text-lav-200">{t.weak_none}</p>
          ) : (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {weak.map((r) => (
                <form key={r.subject + r.topic} action={startPractice} className="flex items-center gap-3 rounded-2xl bg-rose-50 p-4 dark:bg-rose-950/30">
                  <input type="hidden" name="subject" value={r.subject} />
                  <input type="hidden" name="topic" value={r.topic} />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs text-lav-500">{t[r.subject]}</div>
                    <div className="font-semibold">{r.topic}</div>
                    <div className="text-sm font-bold text-rose-600">{r.pct}%</div>
                  </div>
                  <button className="btn-primary">{t.practice_btn}</button>
                </form>
              ))}
            </div>
          )}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        {(['math', 'geo'] as Subject[]).map((s) => (
          <section key={s} className="card p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-2xl font-bold">{t[s]}</h2>
              <form action={startPractice}>
                <input type="hidden" name="subject" value={s} />
                <button className="btn-outline">{t.mixed_10}</button>
              </form>
            </div>
            <div className="mt-4 divide-y divide-lav-100 dark:divide-night-600">
              {rows.filter((r) => r.subject === s).map((r) => (
                <form key={r.topic} action={startPractice} className="flex items-center gap-3 py-3">
                  <input type="hidden" name="subject" value={s} />
                  <input type="hidden" name="topic" value={r.topic} />
                  <div className="min-w-0 flex-1">
                    <div className="flex justify-between text-sm">
                      <span className="font-medium">{r.topic}</span>
                      <span className="text-lav-500">{r.pct === null ? t.not_tried : `${r.pct}%`}</span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-lav-100 dark:bg-night-700">
                      <div className={`h-full rounded-full ${barColor(r.pct)}`} style={{ width: `${r.pct ?? 0}%` }} />
                    </div>
                  </div>
                  <button className="btn-ghost !px-3 !py-1.5 text-xs">{t.practice_btn} →</button>
                </form>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
