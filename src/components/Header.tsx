import Link from 'next/link';
import { Logo } from './Logo';
import { Avatar } from './Avatar';
import { ThemeToggle } from './ThemeToggle';
import { LangSwitch } from './LangSwitch';
import { signOut } from '@/app/actions';
import { fullName, type Profile } from '@/lib/types';
import type { Dict } from '@/lib/i18n/dict';

export function Header({ profile, t, friendsLabel }: { profile: Profile | null; t: Dict; friendsLabel: string }) {
  const links = [
    { href: '/dashboard', label: t.nav_home },
    { href: '/variants', label: t.nav_variants },
    { href: '/practice', label: t.nav_practice },
    { href: '/map', label: t.nav_map },
    { href: '/leaderboard', label: t.nav_leaderboard },
    { href: '/friends', label: friendsLabel },
    ...(profile?.role === 'admin' ? [{ href: '/admin', label: t.nav_admin }] : []),
  ];
  return (
    <header className="sticky top-0 z-30 border-b border-lav-200/70 bg-lav-50/85 backdrop-blur dark:border-night-700 dark:bg-night-900/85">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
        <Logo href="/dashboard" />
        <nav className="ml-4 hidden gap-1 md:flex">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="btn-ghost !py-2">
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="flex-1" />
        <LangSwitch />
        <ThemeToggle />
        {profile && (
          <Link href="/profile" className="flex items-center gap-2 rounded-full p-1 hover:bg-lav-100 dark:hover:bg-night-700">
            <Avatar url={profile.avatar_url} name={fullName(profile)} size={34} />
          </Link>
        )}
        <form action={signOut}>
          <button className="btn-ghost !px-3 text-xs">{t.sign_out}</button>
        </form>
      </div>
      <nav className="flex gap-1 overflow-x-auto px-3 pb-2 md:hidden">
        {links.map((l) => (
          <Link key={l.href} href={l.href} className="chip whitespace-nowrap">
            {l.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
