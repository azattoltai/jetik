import { getDict } from '@/lib/i18n/server';
import { adminDict } from '@/lib/i18n/admin';
import { Flash } from '@/components/admin/Flash';
import { importQuestions } from '../actions';

export default async function AdminImport(props: { searchParams: Promise<{ msg?: string; err?: string }> }) {
  const sp = await props.searchParams;
  const { locale } = await getDict();
  const a = adminDict(locale);
  return (
    <div className="space-y-4">
      <Flash msg={sp.msg} err={sp.err} />
      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <section className="card p-6">
          <h2 className="text-xl font-bold">{a.import_title}</h2>
          <p className="mt-2 text-sm text-lav-700/80 dark:text-lav-200/70">{a.import_d}</p>
          <form action={importQuestions} className="mt-4 space-y-3">
            <textarea name="json" required rows={14} className="input font-mono text-xs" placeholder='{"contexts": [], "questions": [ ... ]}' />
            <button className="btn-primary">{a.import_btn}</button>
          </form>
        </section>
        <section className="card p-6">
          <h2 className="text-xl font-bold">{a.export_title}</h2>
          <p className="mt-2 text-sm text-lav-700/80 dark:text-lav-200/70">{a.export_d}</p>
          <a href="/admin/export" className="btn-outline mt-4">{a.export_btn}</a>
        </section>
      </div>
    </div>
  );
}
