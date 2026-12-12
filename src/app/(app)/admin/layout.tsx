import { requireProfile } from '@/lib/auth';
import { getDict } from '@/lib/i18n/server';
import { adminDict } from '@/lib/i18n/admin';
import { AdminNav } from '@/components/admin/AdminNav';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { profile } = await requireProfile();
  const { t, locale } = await getDict();
  if (profile.role !== 'admin') return <div className="card p-8">{t.admin_only}</div>;
  const a = adminDict(locale);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <span className="label-bar">{t.admin_title}</span>
      </div>
      <AdminNav
        tabs={[
          { href: '/admin', label: a.tab_overview },
          { href: '/admin/questions', label: a.tab_questions },
          { href: '/admin/contexts', label: a.tab_contexts },
          { href: '/admin/variants', label: a.tab_variants },
          { href: '/admin/users', label: a.tab_users },
          { href: '/admin/import', label: a.tab_import },
        ]}
      />
      {children}
    </div>
  );
}
