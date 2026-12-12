import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { getDict, fmtDate } from '@/lib/i18n/server';
import { adminDict } from '@/lib/i18n/admin';
import { pick, type L } from '@/lib/types';
import { Flash } from '@/components/admin/Flash';
import { toggleQuestion } from '../actions';

export const dynamic = 'force-dynamic';

const PAGE = 50;
type QRow = { id: number; subject: string; kind: string; difficulty: string; topic: string | null; body: L; active: boolean; last_used_at: string | null };
type SP = { s?: string; k?: string; d?: string; a?: string; topic?: string; q?: string; p?: string; msg?: string; err?: string };

export default async function AdminQuestions(props: { searchParams: Promise<SP> }) {
  const sp = await props.searchParams;
  const supabase = await createClient();
  const { t, locale } = await getDict();
  const a = adminDict(locale);
  const page = Math.max(0, Number(sp.p) || 0);

  let qq = supabase
    .from('questions')
    .select('id, subject, kind, difficulty, topic, body, active, last_used_at', { count: 'exact' })
    .order('id', { ascending: false })
    .range(page * PAGE, page * PAGE + PAGE - 1);
  if (sp.s) qq = qq.eq('subject', sp.s);
  if (sp.k) qq = qq.eq('kind', sp.k);
  if (sp.d) qq = qq.eq('difficulty', sp.d);
  if (sp.a === '1') qq = qq.eq('active', true);
  if (sp.a === '0') qq = qq.eq('active', false);
  if (sp.topic) qq = qq.eq('topic', sp.topic);
  if (sp.q) {
    const q = sp.q.replace(/[%,()]/g, ' ').trim();
    if (/^\d+$/.test(q)) qq = qq.eq('id', Number(q));
    else if (q) qq = qq.or(`body->>kk.ilike.%${q}%,body->>ru.ilike.%${q}%,topic.ilike.%${q}%`);
  }
  const [{ data: questions, count, error }, { data: topicRows }] = await Promise.all([
    qq,
    supabase.from('questions').select('topic').not('topic', 'is', null).limit(2000),
  ]);
  const topics = Array.from(new Set((topicRows ?? []).map((r) => r.topic as string))).sort((x, y) => x.localeCompare(y));

  const link = (patch: Partial<SP>) => {
    const p = new URLSearchParams();
    const next = { ...sp, msg: undefined, err: undefined, p: undefined, ...patch };
    Object.entries(next).forEach(([k, v]) => v && p.set(k, String(v)));
    const qs = p.toString();
    return `/admin/questions${qs ? '?' + qs : ''}`;
  };
  const chip = (on: boolean) => (on ? 'chip !bg-lav-600 !text-white' : 'chip');
  const kinds: Record<string, string> = { single: a.kind_single, context: a.kind_context, match: a.kind_match, multi: a.kind_multi };
  const pages = Math.ceil((count ?? 0) / PAGE);

  return (
    <div className="space-y-4">
      <Flash msg={sp.msg} err={sp.err ?? error?.message} />
      <section className="card space-y-3 p-5">
        <div className="flex flex-wrap items-center gap-3">
          <form className="flex flex-1 gap-2" action="/admin/questions">
            {Object.entries(sp).map(([k, v]) => (v && !['q', 'p', 'msg', 'err'].includes(k) ? <input key={k} type="hidden" name={k} value={v} /> : null))}
            <input name="q" defaultValue={sp.q} placeholder={`${a.search} (ID)`} className="input !py-2" />
            <button className="btn-outline">{a.filter}</button>
          </form>
          <Link href="/admin/questions/new" className="btn-primary">{a.new_question}</Link>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Link href={link({ s: undefined })} className={chip(!sp.s)}>{a.all}</Link>
          <Link href={link({ s: 'math' })} className={chip(sp.s === 'math')}>{t.math}</Link>
          <Link href={link({ s: 'geo' })} className={chip(sp.s === 'geo')}>{t.geo}</Link>
          <span className="mx-1 text-lav-300">|</span>
          {Object.entries(kinds).map(([k, label]) => (
            <Link key={k} href={link({ k: sp.k === k ? undefined : k })} className={chip(sp.k === k)}>{label}</Link>
          ))}
          <span className="mx-1 text-lav-300">|</span>
          {['A', 'B', 'C'].map((d) => (
            <Link key={d} href={link({ d: sp.d === d ? undefined : d })} className={chip(sp.d === d)}>{d}</Link>
          ))}
          <span className="mx-1 text-lav-300">|</span>
          <Link href={link({ a: sp.a === '1' ? undefined : '1' })} className={chip(sp.a === '1')}>{a.only_active}</Link>
          <Link href={link({ a: sp.a === '0' ? undefined : '0' })} className={chip(sp.a === '0')}>{a.only_off}</Link>
        </div>
        {topics.length > 0 && (
          <form action="/admin/questions" className="flex items-center gap-2 text-sm">
            {Object.entries(sp).map(([k, v]) => (v && !['topic', 'p', 'msg', 'err'].includes(k) ? <input key={k} type="hidden" name={k} value={v} /> : null))}
            <span>{a.topic}:</span>
            <select name="topic" defaultValue={sp.topic ?? ''} className="input !w-auto !py-1.5 text-sm">
              <option value="">{a.all}</option>
              {topics.map((tp) => <option key={tp} value={tp}>{tp}</option>)}
            </select>
            <button className="btn-ghost !py-1.5">{a.filter}</button>
          </form>
        )}
        <p className="text-sm text-lav-500">{count ?? 0} {a.found}</p>
      </section>

      <section className="card overflow-x-auto">
        <table className="w-full min-w-[820px] text-sm">
          <thead className="bg-lav-100 text-left dark:bg-night-700">
            <tr>
              <th className="p-2">ID</th><th className="p-2">{a.subject}</th><th className="p-2">{a.kind}</th>
              <th className="p-2">{a.difficulty}</th><th className="p-2">{a.topic}</th><th className="p-2">{a.text}</th>
              <th className="p-2">{a.last_used}</th><th className="p-2"></th>
            </tr>
          </thead>
          <tbody>
            {((questions as QRow[] | null) ?? []).map((q) => (
              <tr key={q.id} className={`border-t border-lav-100 align-top dark:border-night-600 ${q.active ? '' : 'opacity-50'}`}>
                <td className="p-2 font-mono"><Link href={`/admin/questions/${q.id}`} className="underline">{q.id}</Link></td>
                <td className="p-2">{q.subject === 'math' ? t.math : t.geo}</td>
                <td className="p-2 text-xs">{kinds[q.kind]}</td>
                <td className="p-2 font-bold">{q.difficulty}</td>
                <td className="p-2 text-xs">{q.topic}</td>
                <td className="max-w-md p-2">
                  <Link href={`/admin/questions/${q.id}`} className="line-clamp-2 hover:underline" dangerouslySetInnerHTML={{ __html: pick(q.body, locale) }} />
                </td>
                <td className="p-2 text-xs text-lav-500">{q.last_used_at ? fmtDate(q.last_used_at, locale, false) : a.never}</td>
                <td className="p-2">
                  <form action={toggleQuestion}>
                    <input type="hidden" name="id" value={q.id} />
                    <input type="hidden" name="active" value={String(q.active)} />
                    <button className="chip whitespace-nowrap">{q.active ? a.on : a.off}</button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {pages > 1 && (
        <div className="flex items-center justify-center gap-3 text-sm">
          {page > 0 ? <Link href={link({ p: String(page - 1) })} className="btn-outline">{a.prev}</Link> : <span />}
          <span>{page + 1} / {pages}</span>
          {page + 1 < pages ? <Link href={link({ p: String(page + 1) })} className="btn-outline">{a.next}</Link> : <span />}
        </div>
      )}
    </div>
  );
}
