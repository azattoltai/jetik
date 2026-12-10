import { requireProfile } from '@/lib/auth';
import { getDict } from '@/lib/i18n/server';
import { ProfileForm } from './ProfileForm';
import { Rings } from '@/components/Star';
import { BadgesGrid, LevelStar } from '@/components/GameCard';
import type { Game } from '@/lib/badges';

type Stats = { total_points: number; tests: number; best: number; week_points: number; week_rank: number | null };

export default async function ProfilePage(props: { searchParams: Promise<{ setup?: string }> }) {
  const searchParams = await props.searchParams;
  const { supabase, user, profile } = await requireProfile({ allowIncomplete: true });
  const { t, locale } = await getDict();
  const [{ data }, { data: game }] = await Promise.all([supabase.rpc('my_stats'), supabase.rpc('my_game')]);
  const g = game as Game | null;
  const s = (data as Stats) ?? { total_points: 0, tests: 0, best: 0, week_points: 0, week_rank: null };
  const needsSetup = !profile?.first_name || !profile?.last_name;

  return (
    <div className="space-y-6">
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="card p-7 lg:col-span-2">
        <span className="label-bar">{t.profile_title}</span>
        {(needsSetup || searchParams.setup) && (
          <p className="mt-4 rounded-xl bg-lav-100 p-3 text-sm text-lav-800 dark:bg-night-700 dark:text-lav-100">{t.profile_setup}</p>
        )}
        <ProfileForm
          userId={user.id}
          email={user.email ?? ''}
          initial={{ first_name: profile?.first_name ?? '', last_name: profile?.last_name ?? '', avatar_url: profile?.avatar_url ?? null }}
        />
      </div>
      <div className="card relative h-fit p-7">
        <Rings className="absolute right-6 top-7 text-lav-300 dark:text-night-600" />
        <span className="label-bar">{t.my_stats}</span>
        {g && (
          <div className="mt-5 flex items-center gap-3">
            <LevelStar level={g.level} size={52} />
            <div><div className="font-display text-lg font-bold">{t.level} {g.level}</div><div className="text-xs text-lav-500">{g.xp} XP · 🔥 {g.streak}</div></div>
          </div>
        )}
        <dl className="mt-5 space-y-3 text-sm">
          {[
            [t.total_points, s.total_points],
            [t.week_points, s.week_points],
            [t.week_rank, s.week_rank ? `#${s.week_rank}` : '—'],
            [t.tests_done, s.tests],
            [t.best_score, `${s.best} / 100`],
          ].map(([k, v]) => (
            <div key={String(k)} className="flex justify-between border-b border-lav-100 pb-2 dark:border-night-600">
              <dt className="text-lav-700/80 dark:text-lav-200/70">{k}</dt>
              <dd className="font-bold">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
    {g && <BadgesGrid g={g} t={t} locale={locale} />}
    </div>
  );
}
