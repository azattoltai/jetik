import Link from 'next/link';
import { requireProfile, nextRelease } from '@/lib/auth';
import { getDict, fmtDate } from '@/lib/i18n/server';
import { Star, Sparkle, Rings } from '@/components/Star';
import { Podium } from '@/components/Podium';
import { VariantCard, type VariantRow } from '@/components/VariantCard';
import type { LeaderRow } from '@/lib/types';
import { GameCard } from '@/components/GameCard';
import type { Game } from '@/lib/badges';

type Stats = { total_points: number; tests: number; best: number; week_points: number; week_rank: number | null };

export default async function Dashboard() {
  const { supabase, user, profile } = await requireProfile();
  const { t, locale } = await getDict();

  const [{ data: stats }, { data: top }, { data: variants }, { data: attempts }, { data: game }] = await Promise.all([
    supabase.rpc('my_stats'),
    supabase.rpc('weekly_leaderboard', { p_offset: 0, p_limit: 3 }),
    supabase.from('variants').select('id, number, level, publish_at').lte('publish_at', new Date().toISOString()).order('number', { ascending: false }).limit(3),
    supabase.from('attempts').select('id, variant_id, finished_at, total, deadline').eq('user_id', user.id),
    supabase.rpc('my_game'),
  ]);
  const s = (stats as Stats) ?? { total_points: 0, tests: 0, best: 0, week_points: 0, week_rank: null };

  const cards = [
    { label: t.week_points, value: s.week_points },
    { label: t.week_rank, value: s.week_rank ? `#${s.week_rank}` : '—' },
    { label: t.total_points, value: s.total_points },
    { label: t.tests_done, value: s.tests },
  ];

  return (
    <div className="space-y-8">
      <section className="card relative overflow-hidden p-7">
        <Star size={240} points={16} inner={0.55} className="pointer-events-none absolute -right-16 -top-20 text-lav-200 dark:text-night-700" />
        <div className="relative">
          <span className="label-bar"><Sparkle size={12} /> {t.brand_tagline}</span>
          <h1 className="mt-4 text-3xl font-bold text-lav-900 dark:text-white md:text-4xl">
            {t.hello}, {profile.first_name}!
          </h1>
          <p className="mt-2 text-sm text-lav-800/70 dark:text-lav-200/70">
            {t.next_release}: <b>{fmtDate(nextRelease(), locale)}</b>. {t.release_rule}
          </p>
        </div>
        <div className="relative mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
          {cards.map((c) => (
            <div key={c.label} className="rounded-2xl bg-lav-100/70 p-4 dark:bg-night-700">
              <div className="text-xs font-semibold uppercase tracking-wide text-lav-600 dark:text-lav-300">{c.label}</div>
              <div className="mt-1 font-display text-3xl font-bold text-lav-900 dark:text-white">{c.value}</div>
            </div>
          ))}
        </div>
      </section>

      <section className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-2">
        {game && <GameCard g={game as Game} t={t} locale={locale} />}
        <div className="card relative p-6">
          <Rings className="absolute right-5 top-6 text-lav-300 dark:text-night-600" />
          <span className="label-bar">{t.top3_week}</span>
          <div className="mt-6">
            <Podium rows={(top as LeaderRow[]) ?? []} empty={t.no_results_yet} pointsLabel={t.lb_points} />
          </div>
          <Link href="/leaderboard" className="btn-ghost mt-4 w-full">{t.lb_title} →</Link>
        </div>
        </div>
        <div className="lg:col-span-3">
          <div className="mb-3 flex items-center justify-between">
            <span className="label-bar">{t.latest_variants}</span>
            <Link href="/variants" className="text-sm font-semibold text-lav-600 hover:underline dark:text-lav-300">{t.all_variants} →</Link>
          </div>
          <div className="space-y-3">
            {(variants as VariantRow[] | null)?.length ? (
              (variants as VariantRow[]).map((v) => (
                <VariantCard key={v.id} v={v} attempts={(attempts ?? []).filter((a) => a.variant_id === v.id)} t={t} locale={locale} />
              ))
            ) : (
              <div className="card p-6 text-sm text-lav-700 dark:text-lav-200">{t.no_variants}</div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
