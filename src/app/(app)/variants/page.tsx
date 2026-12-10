import { requireProfile } from '@/lib/auth';
import { getDict } from '@/lib/i18n/server';
import { VariantCard, type VariantRow } from '@/components/VariantCard';

export default async function VariantsPage(props: { searchParams: Promise<{ error?: string }> }) {
  const searchParams = await props.searchParams;
  const { supabase, user } = await requireProfile();
  const { t, locale } = await getDict();
  const [{ data: variants }, { data: attempts }] = await Promise.all([
    supabase.from('variants').select('id, number, level, publish_at').lte('publish_at', new Date().toISOString()).order('number', { ascending: false }),
    supabase.from('attempts').select('id, variant_id, finished_at, total, deadline').eq('user_id', user.id),
  ]);
  return (
    <div>
      <span className="label-bar">{t.nav_variants}</span>
      <h1 className="mt-3 text-3xl font-bold text-lav-900 dark:text-white">{t.math} – {t.geo}</h1>
      <p className="mt-1 text-sm text-lav-800/70 dark:text-lav-200/70">{t.release_rule} {t.retake_note}</p>
      {searchParams.error && <p className="mt-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">{searchParams.error}</p>}
      <div className="mt-6 grid gap-3 md:grid-cols-2">
        {(variants as VariantRow[] | null)?.length ? (
          (variants as VariantRow[]).map((v) => (
            <VariantCard key={v.id} v={v} attempts={(attempts ?? []).filter((a) => a.variant_id === v.id)} t={t} locale={locale} />
          ))
        ) : (
          <div className="card p-6 text-sm">{t.no_variants}</div>
        )}
      </div>
    </div>
  );
}
