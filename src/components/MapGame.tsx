'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { geoNaturalEarth1, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import world from 'world-atlas/countries-110m.json';
import { createClient } from '@/lib/supabase/client';
import { useI18n } from '@/lib/i18n/client';
import { COUNTRIES, normalizeName } from '@/lib/countries';
import { Avatar } from './Avatar';
import { fullName } from '@/lib/types';

const W = 960;
const H = 470;
type Mode = 1 | 2 | 5;
type Shape = { name: string; d: string; playable: boolean };
type TopRow = { rank: number; user_id: string; first_name: string | null; last_name: string | null; avatar_url: string | null; best: number };

function buildShapes(): Shape[] {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const topo = world as any;
  const fc = feature(topo, topo.objects.countries) as unknown as GeoJSON.FeatureCollection<GeoJSON.Geometry, { name: string }>;
  const features = fc.features.filter((f) => f.properties?.name !== 'Antarctica');
  const projection = geoNaturalEarth1().fitSize([W, H], { type: 'FeatureCollection', features });
  const path = geoPath(projection);
  return features.map((f) => ({ name: f.properties.name, d: path(f) ?? '', playable: !!COUNTRIES[f.properties.name] }));
}

function fmt(s: number) {
  const v = Math.max(0, s);
  return `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`;
}

export function MapGame({ best, tops }: { best: Record<string, number | null>; tops: Record<string, TopRow[]> }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const shapes = useMemo(buildShapes, []);
  const total = useMemo(() => shapes.filter((s) => s.playable).length, [shapes]);

  // Атау → картадағы пішін индексі (қазақша, орысша, ағылшынша және қосымша атаулар)
  const index = useMemo(() => {
    const m = new Map<string, number>();
    shapes.forEach((s, i) => {
      if (!s.playable) return;
      [s.name, ...COUNTRIES[s.name]].forEach((n) => m.set(normalizeName(n), i));
    });
    return m;
  }, [shapes]);

  const [mode, setMode] = useState<Mode>(1);
  const [phase, setPhase] = useState<'idle' | 'play' | 'over'>('idle');
  const [found, setFound] = useState<number[]>([]);
  const [input, setInput] = useState('');
  const [flash, setFlash] = useState<{ text: string; ok: boolean } | null>(null);
  const [left, setLeft] = useState(60);
  const [saved, setSaved] = useState<{ best: number; xp: number } | null>(null);
  const endAt = useRef(0);
  const foundRef = useRef<number[]>([]);
  // Ойын серверде басталады: ұпайды сервер уақытпен салыстырып тексереді
  const sessionRef = useRef<Promise<string | null> | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const label = useCallback((name: string) => (COUNTRIES[name] ? COUNTRIES[name][locale === 'ru' ? 1 : 0] : name), [locale]);

  function start() {
    foundRef.current = [];
    setFound([]);
    setInput('');
    setFlash(null);
    setSaved(null);
    sessionRef.current = Promise.resolve(supabase.rpc('start_map', { p_mode: mode })).then(({ data }) => (data as string | null) ?? null);
    endAt.current = Date.now() + mode * 60_000;
    setLeft(mode * 60);
    setPhase('play');
    setTimeout(() => inputRef.current?.focus(), 50);
  }

  const finish = useCallback(async () => {
    setPhase('over');
    const session = await sessionRef.current;
    sessionRef.current = null;
    if (!session) return;
    const names = foundRef.current.map((i) => shapes[i].name);
    const { data } = await supabase.rpc('submit_map', { p_session: session, p_found: names });
    if (data) setSaved(data as { best: number; xp: number });
    router.refresh();
  }, [supabase, shapes, router]);

  useEffect(() => {
    if (phase !== 'play') return;
    const id = setInterval(() => {
      const l = Math.ceil((endAt.current - Date.now()) / 1000);
      setLeft(l);
      if (l <= 0) {
        clearInterval(id);
        finish();
      }
    }, 250);
    return () => clearInterval(id);
  }, [phase, finish]);

  function showFlash(text: string, ok: boolean) {
    setFlash({ text, ok });
    if (flashTimer.current) clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlash(null), 1600);
  }

  function onType(v: string) {
    setInput(v);
    const i = index.get(normalizeName(v));
    if (i === undefined) return;
    if (foundRef.current.includes(i)) {
      showFlash(`${label(shapes[i].name)} — ${t.map_already}`, false);
      setInput('');
      return;
    }
    foundRef.current = [...foundRef.current, i];
    setFound(foundRef.current);
    setInput('');
    showFlash(`✓ ${label(shapes[i].name)}`, true);
  }

  const foundSet = new Set(found);
  const last = found[found.length - 1];

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
      <div className="space-y-4">
        <div className="card p-4">
          <div className="flex flex-wrap items-center gap-3">
            {phase === 'play' ? (
              <>
                <input
                  ref={inputRef}
                  value={input}
                  onChange={(e) => onType(e.target.value)}
                  placeholder={t.map_input}
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                  className="input min-w-[220px] flex-1 !text-lg"
                />
                <div className={`rounded-xl px-4 py-2 font-mono text-xl font-bold tabular-nums ${left <= 10 ? 'bg-rose-500 text-white' : 'bg-lav-100 text-lav-800 dark:bg-night-700 dark:text-lav-100'}`}>
                  {fmt(left)}
                </div>
                <button onClick={() => { endAt.current = Date.now(); }} className="btn-ghost">{t.map_stop}</button>
              </>
            ) : (
              <>
                <div className="flex rounded-full bg-lav-100 p-1 dark:bg-night-700">
                  {([1, 2, 5] as Mode[]).map((m) => (
                    <button
                      key={m}
                      onClick={() => setMode(m)}
                      className={`rounded-full px-4 py-1.5 text-sm font-semibold ${mode === m ? 'bg-lav-600 text-white' : 'text-lav-600 dark:text-lav-200'}`}
                    >
                      {m} {t.map_min}
                    </button>
                  ))}
                </div>
                <button onClick={start} className="btn-primary">{phase === 'over' ? t.map_again : t.start}</button>
              </>
            )}
            <div className="ml-auto text-sm">
              {t.map_found}: <b className="text-lg text-lav-700 dark:text-lav-200">{found.length}</b> / {total}
            </div>
          </div>
          <div className="mt-2 h-6 text-sm">
            {flash && <span className={flash.ok ? 'font-semibold text-emerald-600' : 'text-amber-600'}>{flash.text}</span>}
          </div>
        </div>

        <div className="card overflow-hidden p-2">
          <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full rounded-xl bg-sky-50 dark:bg-night-900" role="img" aria-label={t.map_title}>
            {shapes.map((s, i) => {
              const isFound = foundSet.has(i);
              let cls = 'fill-slate-200 dark:fill-night-700';
              if (s.playable) cls = 'fill-lav-200 dark:fill-night-600';
              if (phase === 'over' && s.playable && !isFound) cls = 'fill-rose-300 dark:fill-rose-900';
              if (isFound) cls = i === last && phase === 'play' ? 'fill-lav-600 dark:fill-lav-300' : 'fill-lav-500 dark:fill-lav-400';
              return (
                <path key={s.name} d={s.d} className={`${cls} stroke-white transition-colors duration-500 dark:stroke-night-900`} strokeWidth={0.6}>
                  {(isFound || phase === 'over') && s.playable && <title>{label(s.name)}</title>}
                </path>
              );
            })}
          </svg>
        </div>

        {phase === 'over' && (
          <div className="card p-5">
            <div className="flex flex-wrap items-center gap-4">
              <div className="font-display text-3xl font-bold">{t.map_over}</div>
              <div className="rounded-full bg-lav-100 px-4 py-1.5 font-semibold text-lav-700 dark:bg-night-700 dark:text-lav-100">
                {found.length} {t.map_countries} · +{saved?.xp ?? found.length} XP
              </div>
              {saved && <div className="text-sm text-lav-600 dark:text-lav-300">{t.map_best} ({mode} {t.map_min}): <b>{saved.best}</b></div>}
            </div>
            <p className="mt-2 text-sm text-lav-600/80 dark:text-lav-300/70">{t.map_missed}</p>
          </div>
        )}

        {found.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {[...found].reverse().map((i) => (
              <span key={i} className="chip">{label(shapes[i].name)}</span>
            ))}
          </div>
        )}
      </div>

      <aside className="space-y-4">
        <div className="card p-5">
          <span className="label-bar">{t.map_best}</span>
          <div className="mt-4 grid grid-cols-3 gap-2 text-center">
            {(['1', '2', '5'] as const).map((m) => (
              <div key={m} className="rounded-xl bg-lav-100/70 p-3 dark:bg-night-700">
                <div className="text-xs text-lav-500">{m} {t.map_min}</div>
                <div className="font-display text-2xl font-bold">{best[m] ?? '—'}</div>
              </div>
            ))}
          </div>
        </div>
        <div className="card p-5">
          <span className="label-bar">{t.map_week_top} · {mode} {t.map_min}</span>
          <div className="mt-4 space-y-2">
            {(tops[String(mode)] ?? []).length === 0 && <p className="text-sm text-lav-500">{t.no_results_yet}</p>}
            {(tops[String(mode)] ?? []).map((r) => (
              <div key={r.user_id} className="flex items-center gap-2.5">
                <span className="w-5 text-sm font-bold text-lav-600">{r.rank}</span>
                <Avatar url={r.avatar_url} name={fullName(r)} size={28} />
                <span className="flex-1 truncate text-sm">{fullName(r)}</span>
                <b className="text-sm">{r.best}</b>
              </div>
            ))}
          </div>
        </div>
        <div className="rounded-2xl bg-lav-100/70 p-4 text-xs leading-relaxed text-lav-700 dark:bg-night-700 dark:text-lav-200">
          <p>{t.map_rules}</p>
          <p className="mt-2 font-semibold">👥 {t.map_online_soon}</p>
        </div>
      </aside>
    </div>
  );
}
