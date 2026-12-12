import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { getDict, fmtDate } from '@/lib/i18n/server';
import { adminDict } from '@/lib/i18n/admin';
import { generateVariant } from './actions';

export const dynamic = 'force-dynamic';

type Cov = { single: number; single_A: number; single_B: number; single_C: number; context: number; contexts: number; match: number; multi: number };
type Overview = {
  users: number; users_week: number; active_week: number; attempts_week: number; finished_week: number;
  avg_total_week: number | null; practice_week: number; map_week: number; questions: number; questions_active: number;
  variants: number; next_variant: string | null; coverage: Partial<Record<'math' | 'geo', Cov>>;
};

/** Сұрақтар қайталанбай неше нұсқаға жетеді */
function enoughFor(c?: Cov) {
  if (!c) return 0;
  return Math.min(Math.floor(c.single / 25), c.contexts, Math.floor(c.match / 5), Math.floor(c.multi / 5));
}

function Stat({ label, value, sub }: { label: string; value: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="card p-5">
      <div className="text-sm text-lav-700/80 dark:text-lav-200/70">{label}</div>
      <div className="mt-1 font-display text-3xl font-bold text-lav-700 dark:text-lav-100">{value}</div>
      {sub && <div className="mt-1 text-xs text-lav-500">{sub}</div>}
    </div>
  );
}

export default async function AdminOverview() {
  const supabase = await createClient();
  const { t, locale } = await getDict();
  const a = adminDict(locale);
  const { data, error } = await supabase.rpc('admin_overview');
  if (error) return <p className="card p-6 text-rose-600">{error.message}</p>;
  const o = data as Overview;

  const rows: { key: keyof Cov; label: string; need: number }[] = [
    { key: 'single', label: a.kind_single, need: 25 },
    { key: 'contexts', label: a.contexts_ready, need: 1 },
    { key: 'match', label: a.kind_match, need: 5 },
    { key: 'multi', label: a.kind_multi, need: 5 },
  ];
  const subjects = [
    { key: 'math' as const, label: t.math },
    { key: 'geo' as const, label: t.geo },
  ];
  const low = subjects.some((s) => enoughFor(o.coverage[s.key]) < 3);

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label={a.users} value={o.users} sub={`+${o.users_week} ${a.users_week}`} />
        <Stat label={a.active_week} value={o.active_week} />
        <Stat label={a.attempts_week} value={o.attempts_week} sub={`${o.finished_week} ${a.finished}`} />
        <Stat label={a.avg_total} value={o.avg_total_week ?? '—'} sub="/ 100" />
        <Stat label={a.practice_week} value={o.practice_week} />
        <Stat label={a.map_week} value={o.map_week} />
        <Stat label={a.questions} value={o.questions} sub={`${o.questions_active} ${a.active}`} />
        <Stat
          label={a.next_variant}
          value={<span className="text-xl">{o.next_variant ? fmtDate(o.next_variant, locale) : a.none}</span>}
          sub={`${a.variants}: ${o.variants}`}
        />
      </div>

      <section className="card p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold">{a.coverage}</h2>
          <div className="flex gap-2">
            <Link href="/admin/questions/new" className="btn-outline">{a.new_question}</Link>
            <form action={generateVariant}>
              <button className="btn-primary">{a.generate_now}</button>
            </form>
          </div>
        </div>
        <p className="mt-2 text-sm text-lav-700/80 dark:text-lav-200/70">{a.coverage_d}</p>
        {low && <p className="mt-3 rounded-xl bg-amber-100 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">{a.low_warning}</p>}
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[480px] text-sm">
            <thead className="bg-lav-100 text-left dark:bg-night-700">
              <tr>
                <th className="p-2"></th>
                {subjects.map((s) => <th key={s.key} className="p-2">{s.label}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key} className="border-t border-lav-100 dark:border-night-600">
                  <td className="p-2">{r.label} <span className="text-xs text-lav-500">(×{r.need})</span></td>
                  {subjects.map((s) => {
                    const c = o.coverage[s.key];
                    const v = c?.[r.key] ?? 0;
                    return (
                      <td key={s.key} className="p-2 font-mono">
                        {v}
                        {r.key === 'single' && c && <span className="ml-2 text-xs text-lav-500">A {c.single_A} · B {c.single_B} · C {c.single_C}</span>}
                      </td>
                    );
                  })}
                </tr>
              ))}
              <tr className="border-t-2 border-lav-200 font-bold dark:border-night-500">
                <td className="p-2">{a.enough_for}</td>
                {subjects.map((s) => {
                  const n = enoughFor(o.coverage[s.key]);
                  return <td key={s.key} className={`p-2 font-mono ${n < 3 ? 'text-rose-600' : 'text-emerald-600'}`}>{n}</td>;
                })}
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
