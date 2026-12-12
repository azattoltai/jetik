import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getDict, fmtDate } from '@/lib/i18n/server';
import { adminDict } from '@/lib/i18n/admin';
import { pick, type L } from '@/lib/types';
import { Flash } from '@/components/admin/Flash';
import { deleteVariant, setVariantPublish } from '../../actions';

export const dynamic = 'force-dynamic';

type VQ = { subject: string; position: number; question_id: number; kind: string; difficulty: string; topic: string | null; body: L; active: boolean; answered: number; avg_pct: number | null };

/** ISO → Алматы уақытындағы datetime-local мәні */
function toLocalInput(iso: string) {
  const d = new Date(new Date(iso).getTime() + 5 * 3600_000);
  return d.toISOString().slice(0, 16);
}

export default async function AdminVariant(props: { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string; err?: string }> }) {
  const { id } = await props.params;
  const sp = await props.searchParams;
  const supabase = await createClient();
  const { t, locale } = await getDict();
  const a = adminDict(locale);
  const [{ data: v }, { data: qs }] = await Promise.all([
    supabase.from('variants').select('id, number, level, publish_at').eq('id', Number(id)).maybeSingle(),
    supabase.rpc('admin_variant_questions', { p_variant: Number(id) }),
  ]);
  if (!v) notFound();
  const list = (qs ?? []) as VQ[];
  const hardest = list.filter((q) => q.answered > 0 && q.avg_pct !== null && q.avg_pct < 60).sort((x, y) => (x.avg_pct ?? 0) - (y.avg_pct ?? 0)).slice(0, 8);

  const Table = ({ subject }: { subject: 'math' | 'geo' }) => (
    <section className="card overflow-x-auto">
      <h3 className="p-4 pb-0 font-bold">{subject === 'math' ? t.math : t.geo}</h3>
      <table className="mt-2 w-full table-fixed text-sm">
        <tbody>
          {list.filter((q) => q.subject === subject).map((q) => (
            <tr key={q.position} className={`border-t border-lav-100 align-top dark:border-night-600 ${q.active ? '' : 'opacity-50'}`}>
              <td className="w-10 p-2 font-mono">{q.position}</td>
              <td className="w-8 p-2 font-bold">{q.difficulty}</td>
              <td className="w-28 p-2 text-xs break-words">{q.topic}</td>
              <td className="p-2 break-words">
                <Link href={`/admin/questions/${q.question_id}`} className="line-clamp-2 hover:underline" dangerouslySetInnerHTML={{ __html: pick(q.body, locale) }} />
              </td>
              <td className={`w-16 p-2 text-right font-mono ${q.avg_pct !== null && q.avg_pct < 25 ? 'text-rose-600' : ''}`}>
                {q.answered > 0 ? `${q.avg_pct}%` : '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/admin/variants" className="btn-ghost !px-3">{a.back}</Link>
        <h2 className="text-xl font-bold">{t.variant} № {v.number}</h2>
        <span className="text-sm text-lav-500">{fmtDate(v.publish_at, locale)}</span>
      </div>
      <Flash msg={sp.msg} err={sp.err} />

      <section className="card flex flex-wrap items-end gap-4 p-5">
        <form action={setVariantPublish} className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="id" value={v.id} />
          <label className="text-sm">
            {a.publish_at}
            <input type="datetime-local" name="publish_at" defaultValue={toLocalInput(v.publish_at)} required className="input mt-1 !py-2" />
          </label>
          <button className="btn-outline">{a.change_time}</button>
        </form>
        <form action={deleteVariant}>
          <input type="hidden" name="id" value={v.id} />
          <button className="btn-danger" title={a.delete_variant_d}>{a.delete_variant}</button>
        </form>
      </section>

      {hardest.length > 0 && (
        <section className="card p-5">
          <h3 className="font-bold">{a.hardest}</h3>
          <p className="text-xs text-lav-500">{a.hardest_d}</p>
          <ul className="mt-3 space-y-1 text-sm">
            {hardest.map((q) => (
              <li key={`${q.subject}-${q.position}`} className="flex gap-3">
                <span className="w-12 shrink-0 font-mono text-rose-600">{q.avg_pct}%</span>
                <span className="w-28 shrink-0 whitespace-nowrap">{q.subject === 'math' ? t.math : t.geo} {q.position}</span>
                <Link href={`/admin/questions/${q.question_id}`} className="line-clamp-1 hover:underline" dangerouslySetInnerHTML={{ __html: pick(q.body, locale) }} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid gap-4 xl:grid-cols-2">
        <Table subject="math" />
        <Table subject="geo" />
      </div>
    </div>
  );
}
