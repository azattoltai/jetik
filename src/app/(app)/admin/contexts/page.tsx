import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { getDict } from '@/lib/i18n/server';
import { adminDict } from '@/lib/i18n/admin';
import type { L } from '@/lib/types';
import { Flash } from '@/components/admin/Flash';
import { saveContext } from '../actions';

export const dynamic = 'force-dynamic';

type Ctx = { id: number; key: string | null; subject: string; title: L; body: L; questions: { count: number }[] };

function ContextForm({ c, a, labels }: { c?: Ctx; a: ReturnType<typeof adminDict>; labels: { math: string; geo: string } }) {
  return (
    <form action={saveContext} className="space-y-3">
      {c && <input type="hidden" name="id" value={c.id} />}
      <div className="grid gap-2 sm:grid-cols-[160px_1fr]">
        <select name="subject" defaultValue={c?.subject ?? 'math'} className="input !py-2">
          <option value="math">{labels.math}</option>
          <option value="geo">{labels.geo}</option>
        </select>
        <input name="key" defaultValue={c?.key ?? ''} placeholder={a.ctx_key} className="input !py-2 font-mono text-sm" />
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <input name="title_kk" defaultValue={c?.title.kk} placeholder={`${a.ctx_title} (kk)`} required className="input !py-2" />
        <input name="title_ru" defaultValue={c?.title.ru} placeholder={`${a.ctx_title} (ru)`} required className="input !py-2" />
        <textarea name="body_kk" defaultValue={c?.body.kk} placeholder={`${a.ctx_body} (kk)`} rows={5} required className="input text-sm" />
        <textarea name="body_ru" defaultValue={c?.body.ru} placeholder={`${a.ctx_body} (ru)`} rows={5} required className="input text-sm" />
      </div>
      <p className="text-xs text-lav-500">{a.html_hint}</p>
      <button className="btn-primary">{a.save}</button>
    </form>
  );
}

export default async function AdminContexts(props: { searchParams: Promise<{ edit?: string; msg?: string; err?: string }> }) {
  const sp = await props.searchParams;
  const supabase = await createClient();
  const { t, locale } = await getDict();
  const a = adminDict(locale);
  const { data } = await supabase.from('contexts').select('id, key, subject, title, body, questions(count)').order('id', { ascending: false });
  const list = (data ?? []) as unknown as Ctx[];
  const labels = { math: t.math, geo: t.geo };

  return (
    <div className="space-y-4">
      <Flash msg={sp.msg} err={sp.err} />
      <details className="card p-5" open={list.length === 0}>
        <summary className="cursor-pointer font-bold">+ {a.new_context}</summary>
        <div className="mt-4"><ContextForm a={a} labels={labels} /></div>
      </details>
      {list.map((c) => {
        const n = c.questions?.[0]?.count ?? 0;
        const editing = sp.edit === String(c.id);
        return (
          <section key={c.id} className="card p-5">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-mono text-sm text-lav-500">#{c.id}</span>
              <span className="chip">{c.subject === 'math' ? t.math : t.geo}</span>
              <h3 className="font-bold">{locale === 'ru' ? c.title.ru : c.title.kk}</h3>
              {c.key && <span className="font-mono text-xs text-lav-500">{c.key}</span>}
              <span className={`text-sm ${n >= 5 ? 'text-emerald-600' : 'text-rose-600'}`}>{n} {a.ctx_questions}</span>
              <div className="flex-1" />
              <Link href={`/admin/questions?k=context&q=&s=${c.subject}`} className="btn-ghost !py-1.5 text-xs">{a.tab_questions}</Link>
              <Link href={`/admin/questions/new?kind=context&subject=${c.subject}&context_id=${c.id}`} className="btn-ghost !py-1.5 text-xs">{a.new_question}</Link>
              <Link href={editing ? '/admin/contexts' : `/admin/contexts?edit=${c.id}`} className="btn-outline !py-1.5 text-xs">{a.edit}</Link>
            </div>
            {editing ? (
              <div className="mt-4"><ContextForm c={c} a={a} labels={labels} /></div>
            ) : (
              <div className="rich mt-3 line-clamp-3 text-sm text-lav-700/80 dark:text-lav-200/70" dangerouslySetInnerHTML={{ __html: locale === 'ru' ? c.body.ru : c.body.kk }} />
            )}
          </section>
        );
      })}
    </div>
  );
}
