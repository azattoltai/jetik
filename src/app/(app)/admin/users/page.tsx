import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { getDict, fmtDate } from '@/lib/i18n/server';
import { adminDict } from '@/lib/i18n/admin';
import { Avatar } from '@/components/Avatar';
import { Flash } from '@/components/admin/Flash';
import { setRole } from '../actions';

export const dynamic = 'force-dynamic';

const PAGE = 50;
type U = { id: string; email: string | null; first_name: string | null; last_name: string | null; avatar_url: string | null; role: string;
  created_at: string; attempts: number; best_total: number | null; xp: number; last_active: string | null; total_count: number };

export default async function AdminUsers(props: { searchParams: Promise<{ q?: string; p?: string; msg?: string; err?: string }> }) {
  const sp = await props.searchParams;
  const supabase = await createClient();
  const { locale } = await getDict();
  const a = adminDict(locale);
  const page = Math.max(0, Number(sp.p) || 0);
  const { data, error } = await supabase.rpc('admin_users', { p_search: sp.q ?? null, p_limit: PAGE, p_offset: page * PAGE });
  const list = (data ?? []) as U[];
  const total = list[0]?.total_count ?? 0;
  const pages = Math.ceil(total / PAGE);
  const link = (p: number) => `/admin/users?${new URLSearchParams({ ...(sp.q ? { q: sp.q } : {}), p: String(p) })}`;

  return (
    <div className="space-y-4">
      <Flash msg={sp.msg} err={sp.err ?? error?.message} />
      <form className="card flex gap-2 p-4" action="/admin/users">
        <input name="q" defaultValue={sp.q} placeholder={`${a.search} (${a.name}, ${a.email})`} className="input !py-2" />
        <button className="btn-outline">{a.filter}</button>
      </form>
      <p className="text-sm text-lav-500">{total} {a.found}</p>
      <section className="card overflow-x-auto">
        <table className="w-full min-w-[900px] text-sm">
          <thead className="bg-lav-100 text-left dark:bg-night-700">
            <tr>
              <th className="p-2">{a.name}</th><th className="p-2">{a.email}</th><th className="p-2">{a.registered}</th>
              <th className="p-2">{a.tests}</th><th className="p-2">{a.best}</th><th className="p-2">{a.xp}</th>
              <th className="p-2">{a.last_active}</th><th className="p-2">{a.role}</th>
            </tr>
          </thead>
          <tbody>
            {list.map((u) => {
              const name = [u.first_name, u.last_name].filter(Boolean).join(' ') || '—';
              return (
                <tr key={u.id} className="border-t border-lav-100 dark:border-night-600">
                  <td className="p-2"><span className="flex items-center gap-2"><Avatar url={u.avatar_url} name={name} size={28} />{name}</span></td>
                  <td className="p-2 text-xs">{u.email}</td>
                  <td className="p-2 text-xs">{fmtDate(u.created_at, locale, false)}</td>
                  <td className="p-2 font-mono">{u.attempts}</td>
                  <td className="p-2 font-mono">{u.best_total ?? '—'}</td>
                  <td className="p-2 font-mono">{u.xp}</td>
                  <td className="p-2 text-xs">{u.last_active ? fmtDate(u.last_active, locale) : '—'}</td>
                  <td className="p-2">
                    <form action={setRole} className="flex items-center gap-2">
                      <input type="hidden" name="id" value={u.id} />
                      <input type="hidden" name="q" value={sp.q ?? ''} />
                      <input type="hidden" name="role" value={u.role === 'admin' ? 'student' : 'admin'} />
                      <span className={u.role === 'admin' ? 'chip !bg-lav-600 !text-white' : 'chip'}>{u.role === 'admin' ? a.admin : a.student}</span>
                      <button className="btn-ghost !px-2 !py-1 text-xs">{u.role === 'admin' ? a.remove_admin : a.make_admin}</button>
                    </form>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
      {pages > 1 && (
        <div className="flex items-center justify-center gap-3 text-sm">
          {page > 0 ? <Link href={link(page - 1)} className="btn-outline">{a.prev}</Link> : <span />}
          <span>{page + 1} / {pages}</span>
          {page + 1 < pages ? <Link href={link(page + 1)} className="btn-outline">{a.next}</Link> : <span />}
        </div>
      )}
    </div>
  );
}
