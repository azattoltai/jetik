import { Logo } from '@/components/Logo';
import { Star } from '@/components/Star';
import { LangSwitch } from '@/components/LangSwitch';
import { ThemeToggle } from '@/components/ThemeToggle';
import { LoginForm } from './LoginForm';
import { getDict } from '@/lib/i18n/server';

export default async function LoginPage(props: { searchParams: Promise<{ error?: string }> }) {
  const searchParams = await props.searchParams;
  const { t } = await getDict();
  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden">
      <Star size={360} points={16} inner={0.55} className="pointer-events-none absolute -left-24 -top-24 text-lav-200 dark:text-night-700" />
      <Star size={220} points={12} className="pointer-events-none absolute -bottom-16 -right-10 text-lav-300/60 dark:text-lav-900/60" />
      <header className="relative mx-auto flex w-full max-w-6xl items-center gap-3 px-4 py-5">
        <Logo />
        <div className="flex-1" />
        <LangSwitch />
        <ThemeToggle />
      </header>
      <main className="relative flex flex-1 items-center justify-center px-4 pb-16">
        <div className="card w-full max-w-md p-8">
          <span className="label-bar">Jetik</span>
          <h1 className="mt-4 text-3xl font-bold text-lav-900 dark:text-white">{t.login_title}</h1>
          <p className="mt-2 text-sm text-lav-800/70 dark:text-lav-200/70">{t.login_sub}</p>
          {searchParams.error && <p className="mt-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">{t.login_error}{searchParams.error}</p>}
          <LoginForm />
        </div>
      </main>
    </div>
  );
}
