'use client';

import { useActionState, useMemo, useState } from 'react';
import type { L } from '@/lib/types';
import type { AdminDict } from '@/lib/i18n/admin';
import { saveQuestion, type SaveState } from '@/app/(app)/admin/actions';

export type QuestionDraft = {
  id: number | null;
  subject: 'math' | 'geo';
  kind: 'single' | 'context' | 'match' | 'multi';
  difficulty: 'A' | 'B' | 'C';
  topic: string;
  context_id: number | null;
  body: L;
  options: L[];
  rows: L[];
  answer: number | number[];
  explanation: L;
  active: boolean;
};

type Ctx = { id: number; subject: string; title: L; n: number };

const empty = (): L => ({ kk: '', ru: '' });
const LETTERS = 'ABCDEF';

function fit(options: L[], n: number) {
  const o = options.slice(0, n);
  while (o.length < n) o.push(empty());
  return o;
}

export function QuestionForm({
  initial,
  contexts,
  topics,
  a,
  labels,
}: {
  initial: QuestionDraft;
  contexts: Ctx[];
  topics: string[];
  a: AdminDict;
  labels: { math: string; geo: string };
}) {
  const [state, action, pending] = useActionState<SaveState, FormData>(saveQuestion, {});
  const [q, setQ] = useState<QuestionDraft>(() => ({
    ...initial,
    options: fit(initial.options, initial.kind === 'multi' ? 6 : 4),
    rows: fit(initial.rows, 2),
  }));
  const [lang, setLang] = useState<'kk' | 'ru'>('kk');

  const set = (patch: Partial<QuestionDraft>) => setQ((p) => ({ ...p, ...patch }));
  const setKind = (kind: QuestionDraft['kind']) =>
    setQ((p) => ({
      ...p,
      kind,
      options: fit(p.options, kind === 'multi' ? 6 : 4),
      answer: kind === 'multi' ? [] : kind === 'match' ? [0, 1] : 0,
      context_id: kind === 'context' ? p.context_id : null,
    }));
  const setOpt = (i: number, l: 'kk' | 'ru', v: string) =>
    setQ((p) => ({ ...p, options: p.options.map((o, j) => (j === i ? { ...o, [l]: v } : o)) }));
  const setRow = (i: number, l: 'kk' | 'ru', v: string) =>
    setQ((p) => ({ ...p, rows: p.rows.map((o, j) => (j === i ? { ...o, [l]: v } : o)) }));

  const multiSel = Array.isArray(q.answer) ? q.answer : [];
  const matchAns = Array.isArray(q.answer) && q.kind === 'match' ? q.answer : [0, 1];
  const ctxOptions = useMemo(() => contexts.filter((c) => c.subject === q.subject), [contexts, q.subject]);
  const ctx = contexts.find((c) => c.id === q.context_id);

  const isCorrect = (i: number) =>
    q.kind === 'multi' ? multiSel.includes(i) : q.kind === 'match' ? matchAns.includes(i) : q.answer === i;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
      <form action={action} className="card space-y-5 p-6">
        {q.id && <input type="hidden" name="id" value={q.id} />}
        {state.error && <p className="rounded-xl bg-rose-100 p-3 text-sm text-rose-800 dark:bg-rose-950 dark:text-rose-200">{state.error}</p>}

        <div className="grid gap-3 sm:grid-cols-4">
          <label className="text-sm">
            {a.subject}
            <select name="subject" value={q.subject} onChange={(e) => set({ subject: e.target.value as QuestionDraft['subject'], context_id: null })} className="input mt-1 !py-2">
              <option value="math">{labels.math}</option>
              <option value="geo">{labels.geo}</option>
            </select>
          </label>
          <label className="text-sm">
            {a.kind}
            <select name="kind" value={q.kind} onChange={(e) => setKind(e.target.value as QuestionDraft['kind'])} className="input mt-1 !py-2">
              <option value="single">{a.kind_single}</option>
              <option value="context">{a.kind_context}</option>
              <option value="match">{a.kind_match}</option>
              <option value="multi">{a.kind_multi}</option>
            </select>
          </label>
          <label className="text-sm">
            {a.difficulty}
            <select name="difficulty" value={q.difficulty} onChange={(e) => set({ difficulty: e.target.value as QuestionDraft['difficulty'] })} className="input mt-1 !py-2">
              <option value="A">A</option>
              <option value="B">B</option>
              <option value="C">C</option>
            </select>
          </label>
          <label className="text-sm">
            {a.topic}
            <input name="topic" list="topics" value={q.topic} onChange={(e) => set({ topic: e.target.value })} className="input mt-1 !py-2" />
            <datalist id="topics">{topics.map((tp) => <option key={tp} value={tp} />)}</datalist>
          </label>
        </div>

        {q.kind === 'context' && (
          <label className="block text-sm">
            {a.context}
            <select name="context_id" value={q.context_id ?? ''} onChange={(e) => set({ context_id: e.target.value ? Number(e.target.value) : null })} className="input mt-1 !py-2">
              <option value="">{a.choose_context}</option>
              {ctxOptions.map((c) => (
                <option key={c.id} value={c.id}>#{c.id} {c.title.kk} ({c.n} {a.ctx_questions})</option>
              ))}
            </select>
          </label>
        )}

        <fieldset className="space-y-2">
          <legend className="font-semibold">{a.body}</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            <textarea name="body_kk" rows={3} value={q.body.kk} onChange={(e) => set({ body: { ...q.body, kk: e.target.value } })} placeholder="Қазақша" className="input text-sm" />
            <textarea name="body_ru" rows={3} value={q.body.ru} onChange={(e) => set({ body: { ...q.body, ru: e.target.value } })} placeholder="Русский" className="input text-sm" />
          </div>
          <p className="text-xs text-lav-500">{a.html_hint}</p>
        </fieldset>

        {q.kind === 'match' && (
          <fieldset className="space-y-2">
            <legend className="font-semibold">{a.rows}</legend>
            {q.rows.map((r, i) => (
              <div key={i} className="grid items-center gap-2 sm:grid-cols-[auto_1fr_1fr_auto]">
                <span className="font-bold">{LETTERS[i]}</span>
                <input name={`row${i}_kk`} value={r.kk} onChange={(e) => setRow(i, 'kk', e.target.value)} placeholder={`${LETTERS[i]}) …`} className="input !py-2 text-sm" />
                <input name={`row${i}_ru`} value={r.ru} onChange={(e) => setRow(i, 'ru', e.target.value)} placeholder={`${LETTERS[i]}) …`} className="input !py-2 text-sm" />
                <select
                  name={i === 0 ? 'answer_a' : 'answer_b'}
                  value={matchAns[i]}
                  onChange={(e) => {
                    const next = [...matchAns];
                    next[i] = Number(e.target.value);
                    set({ answer: next });
                  }}
                  className="input !w-auto !py-2 text-sm"
                >
                  {q.options.map((_, j) => <option key={j} value={j}>→ {j + 1}</option>)}
                </select>
              </div>
            ))}
          </fieldset>
        )}

        <fieldset className="space-y-2">
          <legend className="font-semibold">{a.options}</legend>
          <p className="text-xs text-lav-500">
            {q.kind === 'multi' ? a.options_hint_multi : q.kind === 'match' ? a.options_hint_match : a.options_hint_single}
          </p>
          {q.options.map((o, i) => (
            <div key={i} className="grid items-center gap-2 sm:grid-cols-[auto_1fr_1fr]">
              {q.kind === 'multi' ? (
                <input
                  type="checkbox"
                  name="answer_multi"
                  value={i}
                  checked={multiSel.includes(i)}
                  onChange={(e) => set({ answer: e.target.checked ? [...multiSel, i].sort((x, y) => x - y) : multiSel.filter((x) => x !== i) })}
                  className="h-5 w-5 accent-lav-600"
                />
              ) : q.kind === 'match' ? (
                <span className="w-5 text-center font-mono text-sm">{i + 1}</span>
              ) : (
                <input type="radio" name="answer" value={i} checked={q.answer === i} onChange={() => set({ answer: i })} className="h-5 w-5 accent-lav-600" />
              )}
              <input name={`opt${i}_kk`} value={o.kk} onChange={(e) => setOpt(i, 'kk', e.target.value)} placeholder="Қазақша" className="input !py-2 text-sm" />
              <input name={`opt${i}_ru`} value={o.ru} onChange={(e) => setOpt(i, 'ru', e.target.value)} placeholder="Русский" className="input !py-2 text-sm" />
            </div>
          ))}
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="font-semibold">{a.explanation}</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            <textarea name="expl_kk" rows={2} value={q.explanation.kk} onChange={(e) => set({ explanation: { ...q.explanation, kk: e.target.value } })} placeholder="Қазақша" className="input text-sm" />
            <textarea name="expl_ru" rows={2} value={q.explanation.ru} onChange={(e) => set({ explanation: { ...q.explanation, ru: e.target.value } })} placeholder="Русский" className="input text-sm" />
          </div>
        </fieldset>

        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="active" checked={q.active} onChange={(e) => set({ active: e.target.checked })} className="h-5 w-5 accent-lav-600" />
          {a.is_active}
        </label>

        <div className="flex flex-wrap gap-2">
          <button className="btn-primary" disabled={pending}>{a.save}</button>
          <button name="then" value="new" className="btn-outline" disabled={pending}>{a.save_new}</button>
        </div>
      </form>

      <aside className="space-y-3 lg:sticky lg:top-24 lg:self-start">
        <div className="flex items-center justify-between">
          <h3 className="font-bold">{a.preview}</h3>
          <div className="flex gap-1">
            {(['kk', 'ru'] as const).map((l) => (
              <button key={l} type="button" onClick={() => setLang(l)} className={lang === l ? 'chip !bg-lav-600 !text-white' : 'chip'}>{l.toUpperCase()}</button>
            ))}
          </div>
        </div>
        <div className="card space-y-3 p-5 text-sm">
          {q.kind === 'context' && ctx && <p className="rounded-lg bg-lav-50 p-2 text-xs dark:bg-night-700">📄 {ctx.title[lang]}</p>}
          <p className="font-semibold" dangerouslySetInnerHTML={{ __html: q.body[lang] || '…' }} />
          {q.kind === 'match' && (
            <ul className="space-y-1">
              {q.rows.map((r, i) => <li key={i} dangerouslySetInnerHTML={{ __html: `${r[lang] || LETTERS[i] + ')'} → <b>${matchAns[i] + 1}</b>` }} />)}
            </ul>
          )}
          <ol className="space-y-1">
            {q.options.map((o, i) => (
              <li key={i} className={`flex gap-2 rounded-lg px-2 py-1 ${isCorrect(i) ? 'bg-emerald-100 dark:bg-emerald-950' : ''}`}>
                <span className="font-mono text-lav-500">{q.kind === 'match' ? i + 1 : LETTERS[i]}</span>
                <span dangerouslySetInnerHTML={{ __html: o[lang] || '…' }} />
                {isCorrect(i) && q.kind !== 'match' && <span className="ml-auto text-xs text-emerald-700 dark:text-emerald-300">✓ {a.correct}</span>}
              </li>
            ))}
          </ol>
          {q.explanation[lang] && <p className="border-t border-lav-100 pt-2 text-xs text-lav-700/80 dark:border-night-600 dark:text-lav-200/70" dangerouslySetInnerHTML={{ __html: q.explanation[lang] }} />}
        </div>
      </aside>
    </div>
  );
}
