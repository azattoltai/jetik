import { Header } from '@/components/Header';
import { getUserProfile } from '@/lib/auth';
import { getDict } from '@/lib/i18n/server';
import { redirect } from 'next/navigation';
import { socialDict } from '@/lib/i18n/social';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, profile } = await getUserProfile();
  if (!user) redirect('/login');
  const { t, locale } = await getDict();
  return (
    <>
      <Header profile={profile} t={t} friendsLabel={socialDict(locale).nav_friends} />
      <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
    </>
  );
}
