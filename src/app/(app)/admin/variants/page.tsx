import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { getDict, fmtDate } from '@/lib/i18n/server';
import { adminDict } from '@/lib/i18n/admin';
import { Flash } from '@/components/admin/Flash';
import { generateVariant, scheduleVariant } from '../actions';

export const dynamic = 'force-dynamic';

type V = { id: number; number: number; level: number; publish_at: string; attempts: number; finished: number; avg_total: number | null; avg_math: number | null; avg_geo: number | null };

export default async function AdminVariants(props: { searchParams: Promise<{ msg?: string; err?: string }> }) {
  const sp = await props.searchParams;
  const supabase = await createClient();
  const { t, locale } = await getDict();
  const a = adminDict(locale);
  const { data, error } = await supabase.rpc('admin_variants');
  const list = (data ?? []) as V[];
  const now = Date.now();

  return (
    <div className="space-y-4">
      <Flash msg={sp.msg} err={sp.err ?? error?.message} />
      <section className="card flex flex-wrap items-end gap-4 p-5">
        <form action={generateVariant}>
          <button className="btn-primary">{a.generate_now}</button>
        </form>
        <form action={scheduleVariant} className="flex flex-wrap items-end gap-2">
          <label className="text-sm">
            {a.publish_at}
            <input type="datetime-local" name="publish_at" required className="input mt-1 !py-2" />
          </label>
          <button className="btn-outline">{a.schedule}</button>
        </form>
        <p className="basis-full text-xs text-lav-500">{a.schedule_d}</p>
      </section>

      <section className="card overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="bg-lav-100 text-left dark:bg-night-700">
            <tr>
              <th className="p-2">{t.variant}</th><th className="p-2">{t.level}</th><th className="p-2">{a.publish_at}</th>
              <th className="p-2">{a.attempts}</th><th className="p-2">{a.avg}</th><th className="p-2">{a.math}</th><th className="p-2">{a.geo}</th><th className="p-2"></th>
            </tr>
          </thead>
          <tbody>
            {list.map((v) => {
              const future = new Date(v.publish_at).getTime() > now;
              return (
                <tr key={v.id} className="border-t border-lav-100 dark:border-night-600">
                  <td className="p-2 font-bold">№ {v.number}</td>
                  <td className="p-2">{v.level}</td>
                  <td className="p-2">
                    {fmtDate(v.publish_at, locale)}{' '}
                    <span className={`chip ${future ? '!bg-amber-100 !text-amber-800' : ''}`}>{future ? a.scheduled : a.published}</span>
                  </td>
                  <td className="p-2">{v.finished} / {v.attempts}</td>
                  <td className="p-2 font-mono">{v.avg_total ?? '—'}</td>
                  <td className="p-2 font-mono">{v.avg_math ?? '—'}</td>
                  <td className="p-2 font-mono">{v.avg_geo ?? '—'}</td>
                  <td className="p-2"><Link href={`/admin/variants/${v.id}`} className="btn-ghost !py-1 text-xs">{a.open}</Link></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </div>
  );
}
