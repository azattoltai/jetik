import { requireProfile } from '@/lib/auth';
import { getDict } from '@/lib/i18n/server';
import { MapGame } from '@/components/MapGame';
import type { Game } from '@/lib/badges';

export const dynamic = 'force-dynamic';

export default async function MapPage() {
  const { supabase } = await requireProfile();
  const { t } = await getDict();
  const [{ data: game }, t1, t2, t5] = await Promise.all([
    supabase.rpc('my_game'),
    supabase.rpc('map_top', { p_mode: 1, p_limit: 10 }),
    supabase.rpc('map_top', { p_mode: 2, p_limit: 10 }),
    supabase.rpc('map_top', { p_mode: 5, p_limit: 10 }),
  ]);
  const g = game as Game | null;
  return (
    <div>
      <span className="label-bar">{t.nav_map}</span>
      <h1 className="mt-3 text-3xl font-bold text-lav-900 dark:text-white">{t.map_title}</h1>
      <p className="mb-6 mt-1 max-w-3xl text-sm text-lav-800/70 dark:text-lav-200/70">{t.map_sub}</p>
      <MapGame
        best={g?.map_best ?? { '1': null, '2': null, '5': null }}
        tops={{ '1': t1.data ?? [], '2': t2.data ?? [], '5': t5.data ?? [] }}
      />
    </div>
  );
}
