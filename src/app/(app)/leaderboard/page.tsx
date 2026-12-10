import Link from 'next/link';
import { requireProfile } from '@/lib/auth';
import { getDict, fmtDate } from '@/lib/i18n/server';
import { Podium } from '@/components/Podium';
import { Avatar } from '@/components/Avatar';
import { Star } from '@/components/Star';
import { fullName, type LeaderRow } from '@/lib/types';

export const dynamic = 'force-dynamic';

type Winner = { week_start: string; rank: number; user_id: string; points: number; profiles: { first_name: string | null; last_name: string | null; avatar_url: string | null } | null };

export default async function LeaderboardPage(props: { searchParams: Promise<{ w?: string }> }) {
  const searchParams = await props.searchParams;
  const { supabase, user } = await requireProfile();
  const { t, locale } = await getDict();
  const offset = searchParams.w === '-1' ? -1 : 0;

  const [{ data: rows }, { data: winners }] = await Promise.all([
    supabase.rpc('weekly_leaderboard', { p_offset: offset, p_limit: 100 }),
    supabase.from('weekly_winners').select('week_start, rank, user_id, points').order('week_start', { ascending: false }).order('rank').limit(24),
  ]);
  const list = (rows as LeaderRow[]) ?? [];

  // Құрмет тақтасы үшін профильдер
  const ids = Array.from(new Set(((winners as Winner[] | null) ?? []).map((w) => w.user_id)));
  const { data: profs } = ids.length
    ? await supabase.from('profiles').select('id, first_name, last_name, avatar_url').in('id', ids)
    : { data: [] as { id: string; first_name: string | null; last_name: string | null; avatar_url: string | null }[] };
  const pmap = new Map((profs ?? []).map((p) => [p.id, p]));
  const weeks = new Map<string, Winner[]>();
  ((winners as Winner[] | null) ?? []).forEach((w) => {
    const arr = weeks.get(w.week_start) ?? [];
    arr.push({ ...w, profiles: pmap.get(w.user_id) ?? null });
    weeks.set(w.week_start, arr);
  });

  return (
    <div className="space-y-8">
      <div>
        <span className="label-bar">{t.lb_title}</span>
        <p className="mt-3 text-sm text-lav-800/70 dark:text-lav-200/70">{t.lb_rule}</p>
        <div className="mt-4 flex gap-2">
          <Link href="/leaderboard" className={offset === 0 ? 'btn-primary' : 'btn-outline'}>{t.lb_this_week}</Link>
          <Link href="/leaderboard?w=-1" className={offset === -1 ? 'btn-primary' : 'btn-outline'}>{t.lb_last_week}</Link>
        </div>
      </div>

      <section className="card relative overflow-hidden p-6">
        <Star size={200} points={16} inner={0.55} className="pointer-events-none absolute -left-14 -top-14 text-lav-100 dark:text-night-700" />
        <div className="relative mx-auto max-w-md">
          <Podium rows={list.slice(0, 3)} empty={t.no_results_yet} pointsLabel={t.lb_points} />
        </div>
      </section>

      {list.length > 0 && (
        <section className="card overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-lav-100 text-left dark:bg-night-700">
              <tr>
                <th className="p-3 w-16">{t.lb_place}</th>
                <th className="p-3">{t.lb_user}</th>
                <th className="p-3 text-right">{t.lb_tests}</th>
                <th className="p-3 text-right">{t.lb_points}</th>
              </tr>
            </thead>
            <tbody>
              {list.map((r) => (
                <tr key={r.user_id} className={`border-t border-lav-100 dark:border-night-600 ${r.user_id === user.id ? 'bg-lav-50 dark:bg-night-700/60' : ''}`}>
                  <td className="p-3 font-bold text-lav-600 dark:text-lav-300">#{r.rank}</td>
                  <td className="p-3">
                    <div className="flex items-center gap-3">
                      <Avatar url={r.avatar_url} name={fullName(r)} size={32} />
                      <span className="font-medium">{fullName(r)}</span>
                    </div>
                  </td>
                  <td className="p-3 text-right">{r.tests}</td>
                  <td className="p-3 text-right font-bold">{r.points}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {weeks.size > 0 && (
        <section>
          <span className="label-bar">{t.lb_hall}</span>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {Array.from(weeks.entries()).map(([week, ws]) => (
              <div key={week} className="card p-4">
                <div className="text-xs font-semibold uppercase tracking-wide text-lav-500">{t.lb_week_of}: {fmtDate(week, locale, false)}</div>
                <div className="mt-3 space-y-2">
                  {ws.map((w) => (
                    <div key={w.rank} className="flex items-center gap-3">
                      <span className="w-6 font-bold text-lav-600">{w.rank}</span>
                      <Avatar url={w.profiles?.avatar_url} name={fullName(w.profiles)} size={28} />
                      <span className="flex-1 text-sm">{fullName(w.profiles)}</span>
                      <span className="text-sm font-bold">{w.points}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
