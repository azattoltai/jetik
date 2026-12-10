'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { useI18n } from '@/lib/i18n/client';
import { RichText } from './RichText';
import { Logo } from './Logo';
import { maxPoints, pick, type AnswerValue, type Answers, type AttemptPayload, type Question, type Subject } from '@/lib/types';

const LET = 'ABCDEF';
const SUBJECTS: Subject[] = ['math', 'geo'];

function isAnswered(q: Question, a: AnswerValue | undefined) {
  if (a === undefined || a === null) return false;
  if (q.kind === 'multi') return Array.isArray(a) && a.length > 0;
  if (q.kind === 'match') return Array.isArray(a) && a.some((x) => x >= 0);
  return typeof a === 'number';
}

function fmt(sec: number) {
  const s = Math.max(0, sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const x = s % 60;
  return [h, m, x].map((v) => String(v).padStart(2, '0')).join(':');
}

export function ExamRunner({ data, review = false }: { data: AttemptPayload; review?: boolean }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const a = data.attempt;

  const bySubject = useMemo(() => {
    const m: Record<Subject, Question[]> = { math: [], geo: [] };
    data.questions.forEach((q) => m[q.subject].push(q));
    SUBJECTS.forEach((s) => m[s].sort((x, y) => x.position - y.position));
    return m;
  }, [data.questions]);

  const [answers, setAnswers] = useState<Answers>(() => ({ math: { ...(a.answers?.math ?? {}) }, geo: { ...(a.answers?.geo ?? {}) } }));
  const [cur, setCur] = useState<{ s: Subject; i: number }>({ s: 'math', i: 0 });
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [modal, setModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Таймер сервер уақыты бойынша
  const offset = useMemo(() => new Date(a.now).getTime() - Date.now(), [a.now]);
  const deadline = new Date(a.deadline).getTime();
  const [left, setLeft] = useState(() => Math.floor((deadline - (Date.now() + offset)) / 1000));

  // Автосақтау
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(answers);
  latest.current = answers;

  const persist = useCallback(async () => {
    setSaveState('saving');
    const { error } = await supabase.rpc('save_answers', { p_attempt: a.id, p_answers: latest.current });
    setSaveState(error ? 'error' : 'saved');
  }, [supabase, a.id]);

  function update(s: Subject, pos: number, v: AnswerValue) {
    if (review) return;
    setAnswers((prev) => ({ ...prev, [s]: { ...prev[s], [String(pos)]: v } }));
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(persist, 700);
  }

  const submit = useCallback(async () => {
    if (submitting) return;
    setSubmitting(true);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    await supabase.rpc('save_answers', { p_attempt: a.id, p_answers: latest.current });
    const { error } = await supabase.rpc('submit_attempt', { p_attempt: a.id });
    if (error) {
      setSubmitting(false);
      alertLike(error.message);
      return;
    }
    router.replace(`/result/${a.id}`);
    router.refresh();
  }, [submitting, supabase, a.id, router]);

  const [notice, setNotice] = useState('');
  function alertLike(m: string) {
    setNotice(m);
    setTimeout(() => setNotice(''), 5000);
  }

  useEffect(() => {
    if (review) return;
    const id = setInterval(() => {
      const l = Math.floor((deadline - (Date.now() + offset)) / 1000);
      setLeft(l);
      if (l <= 0) {
        clearInterval(id);
        submit();
      }
    }, 1000);
    return () => clearInterval(id);
  }, [review, deadline, offset, submit]);

  // Бетті жапқанда сақталмаған жауап болса ескерту
  useEffect(() => {
    if (review) return;
    const h = (e: BeforeUnloadEvent) => {
      if (saveState === 'saving') {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [review, saveState]);

  const list = bySubject[cur.s];
  const q = list[cur.i];
  const given = answers[cur.s][String(q?.position)];
  const ctx = q?.context_id ? data.contexts[String(q.context_id)] : null;

  const answeredCount = (s: Subject) => bySubject[s].filter((x) => isAnswered(x, answers[s][String(x.position)])).length;
  const scoreOf = (s: Subject) => bySubject[s].reduce((sum, x) => sum + (x.points ?? 0), 0);
  const unanswered = SUBJECTS.reduce((n, s) => n + bySubject[s].length - answeredCount(s), 0);

  function go(delta: number) {
    let { s, i } = cur;
    i += delta;
    if (i < 0) {
      if (s === 'geo') { s = 'math'; i = bySubject.math.length - 1; } else i = 0;
    } else if (i >= bySubject[s].length) {
      if (s === 'math') { s = 'geo'; i = 0; } else i = bySubject[s].length - 1;
    }
    setCur({ s, i });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  if (!q) return null;
  const kindLabel = { single: t.kind_single, context: t.kind_context, match: t.kind_match, multi: t.kind_multi }[q.kind];
  const isFirst = cur.s === 'math' && cur.i === 0;
  const isLast = cur.s === 'geo' && cur.i === bySubject.geo.length - 1;

  return (
    <div className={review ? '' : 'min-h-screen'}>
      {!review && (
        <div className="sticky top-0 z-30 border-b border-lav-200 bg-white/90 backdrop-blur dark:border-night-700 dark:bg-night-800/90">
          <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
            <Logo href="/dashboard" />
            <span className="chip hidden sm:inline-flex">{t.variant} {a.variant_number}</span>
            <div className="flex-1" />
            <span className="hidden text-xs text-lav-500 sm:inline">
              {saveState === 'saving' ? t.saving : saveState === 'saved' ? t.saved : saveState === 'error' ? t.save_error : ''}
            </span>
            <div className={`rounded-xl px-3 py-1.5 font-mono text-lg font-bold tabular-nums ${left <= 600 ? 'bg-rose-500 text-white' : 'bg-lav-100 text-lav-800 dark:bg-night-700 dark:text-lav-100'}`}>
              {left > 0 ? fmt(left) : t.time_up}
            </div>
            <button onClick={() => setModal(true)} className="btn-primary hidden sm:inline-flex">{t.finish}</button>
          </div>
        </div>
      )}

      <div className={`mx-auto max-w-6xl ${review ? '' : 'px-4 py-6'}`}>
        <div className="flex gap-1">
          {SUBJECTS.map((s) => (
            <button
              key={s}
              onClick={() => setCur({ s, i: 0 })}
              className={`rounded-t-xl px-5 py-2.5 text-sm font-semibold transition ${cur.s === s ? 'bg-white text-lav-700 dark:bg-night-800 dark:text-white' : 'bg-lav-200/60 text-lav-700/70 hover:bg-lav-200 dark:bg-night-700 dark:text-lav-300'}`}
            >
              {t[s]}{' '}
              <span className="ml-1 text-xs font-medium opacity-70">
                {review ? `${scoreOf(s)} / 50` : `${answeredCount(s)} / ${bySubject[s].length}`}
              </span>
            </button>
          ))}
        </div>

        <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
          {/* Сұрақ */}
          <div className="flex min-h-[520px] flex-col rounded-b-2xl rounded-tr-2xl bg-white p-6 shadow-soft dark:bg-night-800 md:p-8">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-lav-100 pb-4 dark:border-night-600">
              <div className="font-display text-xl font-bold text-lav-800 dark:text-white">
                {t[cur.s]} · {q.position}-{t.task}
              </div>
              <div className="flex items-center gap-2">
                <span className="chip">{q.difficulty}</span>
                <span className="chip">{kindLabel}</span>
              </div>
            </div>

            {ctx && (
              <div className="mb-5 rounded-xl border-l-4 border-lav-500 bg-lav-50 p-4 text-[15px] leading-relaxed dark:bg-night-700">
                <div className="mb-2 font-display font-bold text-lav-700 dark:text-lav-200">{t.context}: {pick(ctx.title, locale)}</div>
                <RichText html={pick(ctx.body, locale)} />
                <div className="mt-2 text-xs text-lav-500">{t.context_note}</div>
              </div>
            )}

            <div className="mb-5 text-[17px] leading-relaxed">
              <RichText html={pick(q.body, locale)} />
            </div>

            {(q.kind === 'single' || q.kind === 'context' || q.kind === 'multi') && (
              <div className="flex flex-col gap-2.5">
                {q.options.map((o, idx) => {
                  const multi = q.kind === 'multi';
                  const sel = multi ? Array.isArray(given) && given.includes(idx) : given === idx;
                  let state: '' | 'sel' | 'right' | 'wrong' = sel ? 'sel' : '';
                  if (review) {
                    const right = multi ? (q.answer as number[]).includes(idx) : q.answer === idx;
                    state = right ? 'right' : sel ? 'wrong' : '';
                  }
                  const box = {
                    '': 'border-lav-200 hover:border-lav-400 hover:bg-lav-50 dark:border-night-600 dark:hover:bg-night-700',
                    sel: 'border-lav-500 bg-lav-100 dark:border-lav-400 dark:bg-night-600',
                    right: 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40',
                    wrong: 'border-rose-500 bg-rose-50 dark:bg-rose-950/40',
                  }[state];
                  const dot = {
                    '': 'border-lav-300 text-lav-500 dark:border-night-600',
                    sel: 'border-lav-600 bg-lav-600 text-white',
                    right: 'border-emerald-500 bg-emerald-500 text-white',
                    wrong: 'border-rose-500 bg-rose-500 text-white',
                  }[state];
                  return (
                    <button
                      key={idx}
                      disabled={review}
                      onClick={() => {
                        if (multi) {
                          const arr = Array.isArray(given) ? [...given] : [];
                          const k = arr.indexOf(idx);
                          if (k >= 0) arr.splice(k, 1);
                          else arr.push(idx);
                          update(cur.s, q.position, arr.sort());
                        } else update(cur.s, q.position, idx);
                      }}
                      className={`flex items-start gap-3 rounded-xl border-2 px-4 py-3 text-left transition disabled:cursor-default ${box}`}
                    >
                      <span className={`flex h-8 w-8 shrink-0 items-center justify-center border-2 text-sm font-bold ${multi ? 'rounded-lg' : 'rounded-full'} ${dot}`}>
                        {LET[idx]}
                      </span>
                      <span className="pt-0.5"><RichText html={pick(o, locale)} /></span>
                    </button>
                  );
                })}
                {q.kind === 'multi' && !review && <p className="text-xs text-lav-500">{t.multi_hint}</p>}
              </div>
            )}

            {q.kind === 'match' && q.rows && (
              <div>
                <div className="overflow-hidden rounded-xl border border-lav-200 dark:border-night-600">
                  {q.rows.map((r, ri) => {
                    const cur_ = Array.isArray(given) ? given[ri] ?? -1 : -1;
                    const correct = review ? (q.answer as number[])[ri] : -1;
                    return (
                      <div key={ri} className="flex flex-wrap items-center gap-3 border-b border-lav-100 p-3 last:border-0 dark:border-night-600">
                        <div className="min-w-[200px] flex-1"><RichText html={pick(r, locale)} /></div>
                        <div className="flex gap-1.5">
                          {q.options.map((_, oi) => {
                            const sel = cur_ === oi;
                            let cls = sel ? 'bg-lav-600 text-white border-lav-600' : 'border-lav-300 text-lav-600 hover:bg-lav-100 dark:border-night-600 dark:text-lav-200';
                            if (review) cls = oi === correct ? 'bg-emerald-500 text-white border-emerald-500' : sel ? 'bg-rose-500 text-white border-rose-500' : 'border-lav-200 text-lav-400 dark:border-night-600';
                            return (
                              <button
                                key={oi}
                                disabled={review}
                                onClick={() => {
                                  const arr = Array.isArray(given) ? [...given] : [-1, -1];
                                  while (arr.length < 2) arr.push(-1);
                                  arr[ri] = arr[ri] === oi ? -1 : oi;
                                  update(cur.s, q.position, arr);
                                }}
                                className={`h-9 w-9 rounded-lg border-2 text-sm font-bold transition ${cls}`}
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
                  {q.options.map((o, oi) => (
                    <div key={oi}><b>{oi + 1})</b> <RichText html={pick(o, locale)} /></div>
                  ))}
                </div>
              </div>
            )}

            {review && (
              <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-[15px] leading-relaxed dark:border-amber-900/60 dark:bg-amber-950/30">
                <b className="text-amber-800 dark:text-amber-200">
                  {t.your_points}: {q.points ?? 0} / {maxPoints(q.kind)}
                </b>
                {!isAnswered(q, given) && <span className="text-amber-700 dark:text-amber-300"> ({t.not_answered})</span>}
                {q.explanation && (
                  <div className="mt-1">
                    <span className="font-semibold">{t.explanation}: </span>
                    <RichText html={pick(q.explanation, locale)} />
                  </div>
                )}
              </div>
            )}

            <div className="mt-auto flex justify-between gap-3 pt-6">
              <button onClick={() => go(-1)} disabled={isFirst} className="btn-outline">{t.prev}</button>
              <button onClick={() => go(1)} disabled={isLast} className="btn-primary">{t.next}</button>
            </div>
          </div>

          {/* Навигация */}
          <aside className="h-fit rounded-2xl bg-white p-5 shadow-soft dark:bg-night-800 lg:sticky lg:top-24">
            <div className="font-display text-lg font-bold">{t[cur.s]}</div>
            <div className="mb-3 text-xs text-lav-500">
              {review ? `${scoreOf(cur.s)} / 50` : `${t.answered}: ${answeredCount(cur.s)} / ${list.length}`}
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {list.map((x, i) => {
                const v = answers[cur.s][String(x.position)];
                let cls = 'border-lav-200 bg-white text-lav-800 dark:border-night-600 dark:bg-night-700 dark:text-lav-100';
                if (review) {
                  const p = x.points ?? 0;
                  cls = p === maxPoints(x.kind)
                    ? 'border-emerald-400 bg-emerald-100 text-emerald-900 dark:bg-emerald-900/50 dark:text-emerald-100'
                    : p > 0
                      ? 'border-amber-400 bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-100'
                      : 'border-rose-300 bg-rose-100 text-rose-900 dark:bg-rose-900/40 dark:text-rose-100';
                } else if (isAnswered(x, v)) cls = 'border-lav-400 bg-lav-200 text-lav-900 dark:bg-lav-700 dark:text-white';
                return (
                  <button
                    key={x.position}
                    onClick={() => setCur({ s: cur.s, i })}
                    className={`h-10 rounded-lg border text-sm font-semibold ${cls} ${i === cur.i ? 'ring-2 ring-lav-600 ring-offset-1 dark:ring-lav-300 dark:ring-offset-night-800' : ''}`}
                  >
                    {x.position}
                  </button>
                );
              })}
            </div>
            {review ? (
              <div className="mt-4 flex flex-wrap gap-3 text-xs">
                <span className="text-emerald-600">■ {t.legend_ok}</span>
                <span className="text-amber-600">■ {t.legend_part}</span>
                <span className="text-rose-600">■ {t.legend_bad}</span>
              </div>
            ) : (
              <>
                <p className="mt-4 text-xs leading-relaxed text-lav-500">{t.sections}</p>
                <button onClick={() => setModal(true)} className="btn-danger mt-4 w-full">{t.finish}</button>
              </>
            )}
          </aside>
        </div>
      </div>

      {notice && (
        <div className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-xl bg-rose-600 px-4 py-3 text-sm text-white shadow-lg">{notice}</div>
      )}

      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-lav-950/50 p-4">
          <div className="card w-full max-w-md p-6">
            <h3 className="text-xl font-bold text-lav-800 dark:text-white">{t.finish_q}</h3>
            <p className="mt-3 text-sm text-lav-700 dark:text-lav-200">
              {unanswered > 0 && (
                <>
                  {t.finish_unanswered}
                  <b>{unanswered}</b>.{' '}
                </>
              )}
              {t.finish_note}
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button onClick={() => setModal(false)} className="btn-outline">{t.back}</button>
              <button onClick={submit} disabled={submitting} className="btn-danger">{t.finish}</button>
            </div>
          </div>
        </div>
      )}
      {!review && (
        <div className="pb-10 text-center">
          <Link href="/variants" className="text-xs text-lav-500 hover:underline">{t.nav_variants}</Link>
        </div>
      )}
    </div>
  );
}
