import Link from 'next/link';
import { Logo } from '@/components/Logo';
import { Star, StarBadge, Rings } from '@/components/Star';
import { LangSwitch } from '@/components/LangSwitch';
import { ThemeToggle } from '@/components/ThemeToggle';
import { getDict } from '@/lib/i18n/server';
import { createClient } from '@/lib/supabase/server';

export default async function Landing() {
  const { t } = await getDict();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <div className="relative min-h-screen overflow-hidden">
      <Star size={420} points={16} inner={0.55} className="pointer-events-none absolute -right-28 -top-28 text-lav-300/60 dark:text-lav-800/50" />
      <Star size={160} points={12} className="pointer-events-none absolute -bottom-10 left-10 text-lav-200 dark:text-night-700" />

      <header className="relative mx-auto flex max-w-6xl items-center gap-3 px-4 py-5">
        <Logo />
        <div className="flex-1" />
        <LangSwitch />
        <ThemeToggle />
        <Link href={user ? '/dashboard' : '/login'} className="btn-primary">
          {user ? t.to_cabinet : t.sign_in}
        </Link>
      </header>

      <main className="relative mx-auto max-w-6xl px-4 pb-20 pt-10">
        <div className="max-w-2xl">
          <h1 className="text-4xl font-bold leading-tight text-lav-900 dark:text-white md:text-6xl">{t.landing_title.split('Jetik').map((part, i, arr) => (
            <span key={i}>{part}{i < arr.length - 1 && <span className="text-lav-500">Jetik</span>}</span>
          ))}</h1>
          <p className="mt-5 text-lg text-lav-800/80 dark:text-lav-200/80">{t.landing_sub}</p>
          <Link href={user ? '/dashboard' : '/login'} className="btn-primary mt-8 !px-8 !py-3.5 text-base">
            {user ? t.to_cabinet : t.landing_cta}
          </Link>
        </div>

        <section className="mt-20 grid gap-5 md:grid-cols-3">
          {[
            ['01', t.feat1_t, t.feat1_d],
            ['02', t.feat2_t, t.feat2_d],
            ['03', t.feat3_t, t.feat3_d],
          ].map(([n, title, desc]) => (
            <div key={n} className="card relative p-6">
              <Rings className="absolute right-5 top-5 text-lav-300 dark:text-night-600" />
              <StarBadge n={n} />
              <h3 className="mt-4 text-xl font-bold text-lav-900 dark:text-white">{title}</h3>
              <p className="mt-2 text-sm text-lav-800/75 dark:text-lav-200/75">{desc}</p>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}
