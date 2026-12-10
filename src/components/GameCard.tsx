import Link from 'next/link';
import { Star } from './Star';
import { BADGES, badgeText, type Game } from '@/lib/badges';
import type { Dict } from '@/lib/i18n/dict';
import type { Locale } from '@/lib/types';

export function LevelStar({ level, size = 64 }: { level: number; size?: number }) {
  return (
    <div className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <Star size={size} points={16} className="absolute inset-0 text-lav-500 dark:text-lav-400" />
      <span className="relative font-display font-bold text-white" style={{ fontSize: size * 0.32 }}>{level}</span>
    </div>
  );
}

export function GameCard({ g, t, locale }: { g: Game; t: Dict; locale: Locale }) {
  const span = Math.max(1, g.level_next - g.level_start);
  const pct = Math.min(100, Math.round(((g.xp - g.level_start) / span) * 100));
  const got = BADGES.filter((b) => g.badges.includes(b.code));
  return (
    <div className="card p-6">
      <div className="flex items-center gap-4">
        <LevelStar level={g.level} />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <div className="font-display text-xl font-bold">{t.level} {g.level}</div>
            <div className="text-sm font-semibold text-lav-600 dark:text-lav-300">{g.xp} XP</div>
          </div>
          <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-lav-100 dark:bg-night-600">
            <div className="h-full rounded-full bg-gradient-to-r from-lav-400 to-lav-600" style={{ width: `${pct}%` }} />
          </div>
          <div className="mt-1 text-xs text-lav-500">{g.level_next - g.xp} {t.to_next_level}</div>
        </div>
      </div>
      <div className="mt-5 flex items-center gap-3 rounded-2xl bg-lav-100/70 p-4 dark:bg-night-700">
        <span className={`text-3xl ${g.streak > 0 ? '' : 'grayscale opacity-50'}`}>🔥</span>
        <div>
          <div className="font-display text-2xl font-bold leading-none">{g.streak} <span className="text-sm font-sans font-semibold text-lav-600 dark:text-lav-300">{t.streak}</span></div>
          <div className="mt-1 text-xs text-lav-600 dark:text-lav-300">{g.active_today ? t.streak_today_done : t.streak_today_todo}</div>
        </div>
      </div>
      <div className="mt-4">
        <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-lav-500">{t.badges} · {got.length}/{BADGES.length}</div>
        <div className="flex flex-wrap gap-1.5">
          {BADGES.map((b) => {
            const has = g.badges.includes(b.code);
            const [name, desc] = badgeText(b, locale);
            return (
              <span key={b.code} title={`${name} — ${desc}`} className={`flex h-9 w-9 items-center justify-center rounded-xl text-lg ${has ? 'bg-lav-200 dark:bg-night-600' : 'bg-lav-50 opacity-30 grayscale dark:bg-night-700'}`}>
                {b.icon}
              </span>
            );
          })}
        </div>
        <Link href="/profile" className="mt-3 inline-block text-xs font-semibold text-lav-600 hover:underline dark:text-lav-300">{t.nav_profile} →</Link>
      </div>
    </div>
  );
}

export function BadgesGrid({ g, t, locale }: { g: Game; t: Dict; locale: Locale }) {
  return (
    <div className="card p-7">
      <span className="label-bar">{t.badges}</span>
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {BADGES.map((b) => {
          const has = g.badges.includes(b.code);
          const [name, desc] = badgeText(b, locale);
          return (
            <div key={b.code} className={`rounded-2xl border p-4 text-center ${has ? 'border-lav-300 bg-lav-50 dark:border-lav-700 dark:bg-night-700' : 'border-lav-100 opacity-45 grayscale dark:border-night-600'}`}>
              <div className="text-3xl">{b.icon}</div>
              <div className="mt-2 text-sm font-bold">{name}</div>
              <div className="mt-1 text-xs text-lav-600/80 dark:text-lav-300/70">{desc}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
