import Link from 'next/link';
import { requireProfile } from '@/lib/auth';
import { getDict, fmtDate } from '@/lib/i18n/server';
import { generateVariant, importQuestions, toggleQuestion } from '@/app/actions';
import { pick, type L } from '@/lib/types';

export const dynamic = 'force-dynamic';

type QRow = { id: number; subject: string; kind: string; difficulty: string; topic: string | null; body: L; active: boolean; last_used_at: string | null };

export default async function AdminPage(props: { searchParams: Promise<{ msg?: string; s?: string; k?: string }> }) {
  const searchParams = await props.searchParams;
  const { supabase, profile } = await requireProfile();
  const { t, locale } = await getDict();
  if (profile.role !== 'admin') return <div className="card p-8">{t.admin_only}</div>;

  let qq = supabase.from('questions').select('id, subject, kind, difficulty, topic, body, active, last_used_at').order('id', { ascending: false }).limit(300);
  if (searchParams.s) qq = qq.eq('subject', searchParams.s);
  if (searchParams.k) qq = qq.eq('kind', searchParams.k);
  const [{ data: questions }, { data: variants }, { count }] = await Promise.all([
    qq,
    supabase.from('variants').select('id, number, level, publish_at').order('number', { ascending: false }).limit(20),
    supabase.from('questions').select('id', { count: 'exact', head: true }),
  ]);

  const filter = (s?: string, k?: string) => {
    const p = new URLSearchParams();
    if (s) p.set('s', s);
    if (k) p.set('k', k);
    const qs = p.toString();
    return `/admin${qs ? '?' + qs : ''}`;
  };

  return (
    <div className="space-y-8">
      <div>
        <span className="label-bar">{t.admin_title}</span>
        {searchParams.msg && <p className="mt-4 rounded-xl bg-lav-100 p-3 font-mono text-sm dark:bg-night-700">{searchParams.msg}</p>}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card p-6">
          <h2 className="text-xl font-bold">{t.admin_generate}</h2>
          <p className="mt-2 text-sm text-lav-700/80 dark:text-lav-200/70">{t.admin_generate_d}</p>
          <form action={generateVariant} className="mt-4">
            <button className="btn-primary">{t.admin_generate}</button>
          </form>
          <h3 className="mt-6 font-bold">{t.admin_variants}</h3>
          <ul className="mt-2 space-y-1 text-sm">
            {(variants ?? []).map((v) => (
              <li key={v.id} className="flex justify-between border-b border-lav-100 py-1 dark:border-night-600">
                <span>{t.variant} {v.number} · {t.level} {v.level}</span>
                <span className="text-lav-500">{fmtDate(v.publish_at, locale)}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="card p-6">
          <h2 className="text-xl font-bold">{t.admin_import}</h2>
          <p className="mt-2 text-sm text-lav-700/80 dark:text-lav-200/70">{t.admin_import_d}</p>
          <form action={importQuestions} className="mt-4 space-y-3">
            <textarea name="json" required rows={10} className="input font-mono text-xs" placeholder='{"contexts": [], "questions": [ ... ]}' />
            <button className="btn-primary">{t.admin_import_btn}</button>
          </form>
        </section>
      </div>

      <section className="card p-6">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="mr-4 text-xl font-bold">{t.admin_questions} <span className="text-base font-normal text-lav-500">({count ?? 0})</span></h2>
          <Link href={filter(undefined, searchParams.k)} className={!searchParams.s ? 'chip !bg-lav-600 !text-white' : 'chip'}>{t.admin_all}</Link>
          <Link href={filter('math', searchParams.k)} className={searchParams.s === 'math' ? 'chip !bg-lav-600 !text-white' : 'chip'}>{t.math}</Link>
          <Link href={filter('geo', searchParams.k)} className={searchParams.s === 'geo' ? 'chip !bg-lav-600 !text-white' : 'chip'}>{t.geo}</Link>
          <span className="mx-2 text-lav-300">|</span>
          {['single', 'context', 'match', 'multi'].map((k) => (
            <Link key={k} href={filter(searchParams.s, searchParams.k === k ? undefined : k)} className={searchParams.k === k ? 'chip !bg-lav-600 !text-white' : 'chip'}>{k}</Link>
          ))}
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-lav-100 text-left dark:bg-night-700">
              <tr>
                <th className="p-2">ID</th><th className="p-2"></th><th className="p-2"></th><th className="p-2"></th>
                <th className="p-2">Topic</th><th className="p-2">Text</th><th className="p-2"></th>
              </tr>
            </thead>
            <tbody>
              {((questions as QRow[] | null) ?? []).map((q) => (
                <tr key={q.id} className={`border-t border-lav-100 align-top dark:border-night-600 ${q.active ? '' : 'opacity-50'}`}>
                  <td className="p-2 font-mono">{q.id}</td>
                  <td className="p-2">{q.subject}</td>
                  <td className="p-2">{q.kind}</td>
                  <td className="p-2 font-bold">{q.difficulty}</td>
                  <td className="p-2 text-xs">{q.topic}</td>
                  <td className="max-w-md p-2"><span className="line-clamp-2" dangerouslySetInnerHTML={{ __html: pick(q.body, locale) }} /></td>
                  <td className="p-2">
                    <form action={toggleQuestion}>
                      <input type="hidden" name="id" value={q.id} />
                      <input type="hidden" name="active" value={String(q.active)} />
                      <button className="chip whitespace-nowrap">{q.active ? t.admin_active : t.admin_off}</button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
