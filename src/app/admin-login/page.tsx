import { getDict } from '@/lib/i18n/server';
import { adminDict } from '@/lib/i18n/admin';
import { Logo } from '@/components/Logo';
import { AdminLoginForm } from './AdminLoginForm';

export const dynamic = 'force-dynamic';

export default async function AdminLoginPage() {
  const { locale } = await getDict();
  const a = adminDict(locale);
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center px-4">
      <div className="card p-8">
        <Logo href="/" />
        <h1 className="mt-6 text-2xl font-bold">{a.login_title}</h1>
        <p className="mt-2 text-sm text-lav-700/80 dark:text-lav-200/70">{a.login_d}</p>
        <AdminLoginForm labels={{ login: a.login_email, password: a.login_password, submit: a.login_btn, wrong: a.login_wrong, notAdmin: a.login_not_admin }} />
      </div>
    </main>
  );
}
