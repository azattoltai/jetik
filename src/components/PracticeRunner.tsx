'use client';

import { useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { useI18n } from '@/lib/i18n/client';
import { startPractice } from '@/app/actions';
import { RichText } from './RichText';
import { Star } from './Star';
import { pick, type AnswerValue, type Kind, type L, type Subject } from '@/lib/types';

type PQ = {
  id: number; kind: Kind; difficulty: string; topic: string | null; body: L; options: L[]; rows: L[] | null;
  given?: AnswerValue; points?: number; answer?: number | number[]; explanation?: L | null;
};
export type PracticePayload = {
  session: { id: string; subject: Subject; topic: string | null; earned: number; max_total: number; finished_at: string | null };
  questions: PQ[];
};
type Res = { points: number; max: number; answer: number | number[]; explanation: L | null };

const LET = 'ABCDEF';
const maxOf = (k: Kind) => (k === 'single' || k === 'context' ? 1 : 2);

export function PracticeRunner({ data }: { data: PracticePayload }) {
  const { t, locale } = useI18n();
  const [supabase] = useState(() => createClient());
  const qs = data.questions;
  const [sel, setSel] = useState<Record<number, AnswerValue>>(() =>
    Object.fromEntries(qs.filter((q) => q.given !== undefined).map((q) => [q.id, q.given as AnswerValue])),
  );
  const [res, setRes] = useState<Record<number, Res>>(() =>
    Object.fromEntries(
      qs.filter((q) => q.points !== undefined).map((q) => [q.id, { points: q.points!, max: maxOf(q.kind), answer: q.answer!, explanation: q.explanation ?? null }]),
    ),
  );
  const firstOpen = qs.findIndex((q) => q.points === undefined);
  const [idx, setIdx] = useState(firstOpen === -1 ? qs.length - 1 : firstOpen);
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState(firstOpen === -1);

  const q = qs[idx];
  const r = res[q.id];
  const given = sel[q.id];
  const answered = Object.keys(res).length;
  const earned = Object.values(res).reduce((s, x) => s + x.points, 0);
  const maxTotal = qs.reduce((s, x) => s + maxOf(x.kind), 0);

  function choose(v: AnswerValue) {
    if (r) return;
    setSel((p) => ({ ...p, [q.id]: v }));
  }
  const ready =
    given !== undefined &&
    (q.kind === 'multi' ? Array.isArray(given) && given.length > 0 : q.kind === 'match' ? Array.isArray(given) && given.every((x) => x >= 0) : true);

  async function check() {
    setBusy(true);
    const { data: out, error } = await supabase.rpc('answer_practice', { p_session: data.session.id, p_question: q.id, p_given: given });
    setBusy(false);
    if (!error && out) setRes((p) => ({ ...p, [q.id]: out as Res }));
  }

  if (summary) {
    return (
      <div className="mx-auto max-w-xl">
        <div className="card relative overflow-hidden p-8 text-center">
          <Star size={220} points={16} inner={0.55} className="pointer-events-none absolute -right-16 -top-16 text-lav-100 dark:text-night-700" />
          <div className="relative">
            <span className="label-bar">{t.practice_done}</span>
            <div className="mt-5 font-display text-6xl font-bold text-lav-600 dark:text-lav-300">
              {earned}<span className="text-2xl text-lav-400"> / {maxTotal}</span>
            </div>
            <div className="mt-2 text-sm text-lav-600 dark:text-lav-300">{data.session.topic ?? t.mixed_10} · {t[data.session.subject]}</div>
            <div className="mt-4 inline-flex rounded-full bg-lav-100 px-4 py-1.5 font-semibold text-lav-700 dark:bg-night-700 dark:text-lav-100">+{earned * 2} XP</div>
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              <form action={startPractice}>
                <input type="hidden" name="subject" value={data.session.subject} />
                {data.session.topic && <input type="hidden" name="topic" value={data.session.topic} />}
                <button className="btn-primary">{t.again}</button>
              </form>
              <Link href="/practice" className="btn-outline">{t.back_topics}</Link>
              <button onClick={() => { setSummary(false); setIdx(0); }} className="btn-ghost">{t.result_review}</button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const verdict = r ? (r.points === r.max ? 'ok' : r.points > 0 ? 'part' : 'bad') : null;

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <span className="label-bar">{data.session.topic ?? t.mixed_10}</span>
          <span className="ml-2 text-sm text-lav-500">{t[data.session.subject]}</span>
        </div>
        <div className="text-sm font-semibold text-lav-600 dark:text-lav-300">{idx + 1} / {qs.length}</div>
      </div>
      <div className="mb-5 flex gap-1">
        {qs.map((x, i) => {
          const rr = res[x.id];
          const c = rr ? (rr.points === rr.max ? 'bg-emerald-500' : rr.points > 0 ? 'bg-amber-400' : 'bg-rose-400') : i === idx ? 'bg-lav-500' : 'bg-lav-200 dark:bg-night-600';
          return <button key={x.id} onClick={() => setIdx(i)} className={`h-2 flex-1 rounded-full ${c}`} aria-label={String(i + 1)} />;
        })}
      </div>

      <div className="card p-6 md:p-8">
        <div className="mb-4 flex gap-2">
          <span className="chip">{q.difficulty}</span>
          {q.topic && <span className="chip">{q.topic}</span>}
        </div>
        <div className="mb-5 text-[17px] leading-relaxed"><RichText html={pick(q.body, locale)} /></div>

        {q.kind !== 'match' ? (
          <div className="flex flex-col gap-2.5">
            {q.options.map((o, i) => {
              const multi = q.kind === 'multi';
              const on = multi ? Array.isArray(given) && given.includes(i) : given === i;
              let st: 'none' | 'sel' | 'right' | 'wrong' = on ? 'sel' : 'none';
              if (r) {
                const right = multi ? (r.answer as number[]).includes(i) : r.answer === i;
                st = right ? 'right' : on ? 'wrong' : 'none';
              }
              const cls = {
                none: 'border-lav-200 hover:border-lav-400 hover:bg-lav-50 dark:border-night-600 dark:hover:bg-night-700',
                sel: 'border-lav-500 bg-lav-100 dark:bg-night-600',
                right: 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40',
                wrong: 'border-rose-500 bg-rose-50 dark:bg-rose-950/40',
              }[st];
              return (
                <button
                  key={i}
                  disabled={!!r}
                  onClick={() => {
                    if (multi) {
                      const arr = Array.isArray(given) ? [...given] : [];
                      const k = arr.indexOf(i);
                      if (k >= 0) arr.splice(k, 1); else arr.push(i);
                      choose(arr.sort());
                    } else choose(i);
                  }}
                  className={`flex items-start gap-3 rounded-xl border-2 px-4 py-3 text-left transition disabled:cursor-default ${cls}`}
                >
                  <span className={`flex h-8 w-8 shrink-0 items-center justify-center border-2 border-current text-sm font-bold ${multi ? 'rounded-lg' : 'rounded-full'}`}>{LET[i]}</span>
                  <span className="pt-0.5"><RichText html={pick(o, locale)} /></span>
                </button>
              );
            })}
            {q.kind === 'multi' && !r && <p className="text-xs text-lav-500">{t.multi_hint}</p>}
          </div>
        ) : (
          <div>
            <div className="overflow-hidden rounded-xl border border-lav-200 dark:border-night-600">
              {(q.rows ?? []).map((row, ri) => {
                const cur = Array.isArray(given) ? given[ri] ?? -1 : -1;
                const correct = r ? (r.answer as number[])[ri] : -1;
                return (
                  <div key={ri} className="flex flex-wrap items-center gap-3 border-b border-lav-100 p-3 last:border-0 dark:border-night-600">
                    <div className="min-w-[200px] flex-1"><RichText html={pick(row, locale)} /></div>
                    <div className="flex gap-1.5">
                      {q.options.map((_, oi) => {
                        let c = cur === oi ? 'border-lav-600 bg-lav-600 text-white' : 'border-lav-300 text-lav-600 hover:bg-lav-100 dark:border-night-600 dark:text-lav-200';
                        if (r) c = oi === correct ? 'border-emerald-500 bg-emerald-500 text-white' : cur === oi ? 'border-rose-500 bg-rose-500 text-white' : 'border-lav-200 text-lav-400 dark:border-night-600';
                        return (
                          <button
                            key={oi}
                            disabled={!!r}
                            onClick={() => {
                              const arr = Array.isArray(given) ? [...given] : [-1, -1];
                              while (arr.length < 2) arr.push(-1);
                              arr[ri] = arr[ri] === oi ? -1 : oi;
                              choose(arr);
                            }}
                            className={`h-9 w-9 rounded-lg border-2 text-sm font-bold ${c}`}
                          >
                            {oi + 1}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="mt-3 rounded-xl bg-lav-50 p-4 leading-8 dark:bg-night-700">
              {q.options.map((o, oi) => (<div key={oi}><b>{oi + 1})</b> <RichText html={pick(o, locale)} /></div>))}
            </div>
          </div>
        )}

        {r && (
          <div className={`mt-5 rounded-xl border p-4 text-[15px] leading-relaxed ${verdict === 'ok' ? 'border-emerald-300 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950/30' : verdict === 'part' ? 'border-amber-300 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/30' : 'border-rose-300 bg-rose-50 dark:border-rose-900 dark:bg-rose-950/30'}`}>
            <b>{verdict === 'ok' ? t.res_correct : verdict === 'part' ? t.res_partly : t.res_wrong}</b> ({r.points} / {r.max})
            {r.explanation && <div className="mt-1"><RichText html={pick(r.explanation, locale)} /></div>}
          </div>
        )}

        <div className="mt-6 flex justify-between gap-3">
          <button onClick={() => setIdx(Math.max(0, idx - 1))} disabled={idx === 0} className="btn-outline">{t.prev}</button>
          {!r ? (
            <button onClick={check} disabled={!ready || busy} className="btn-primary">{t.check}</button>
          ) : answered === qs.length ? (
            <button onClick={() => setSummary(true)} className="btn-primary">{t.finish_practice}</button>
          ) : (
            <button onClick={() => { const n = qs.findIndex((x, i) => i > idx && !res[x.id]); setIdx(n === -1 ? qs.findIndex((x) => !res[x.id]) : n); }} className="btn-primary">{t.next}</button>
          )}
        </div>
      </div>
    </div>
  );
}
