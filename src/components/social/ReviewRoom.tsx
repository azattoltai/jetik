'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useI18n } from '@/lib/i18n/client';
import { Avatar } from '@/components/Avatar';
import { RichText } from '@/components/RichText';
import { scoreQuestion } from '@/lib/scoring';
import { fullName, maxPoints, pick, type Answers, type L, type Question, type Subject } from '@/lib/types';
import type { SocialDict } from '@/lib/i18n/social';

export type Member = { user_id: string; first_name: string | null; last_name: string | null; avatar_url: string | null; total: number | null; score_math: number | null; score_geo: number | null; answers: Answers | null };
type Msg = { id: number; user_id: string; subject: Subject | null; position: number | null; body: string; created_at: string };

const LET = 'ABCDEF';
const key = (s: Subject | null, p: number | null) => (s && p ? `${s}:${p}` : 'general');

function fmtAnswer(q: Question, v: unknown) {
  if (v === undefined || v === null) return null;
  if (q.kind === 'match' && Array.isArray(v)) return `A→${v[0] >= 0 ? v[0] + 1 : '?'}, B→${v[1] >= 0 ? v[1] + 1 : '?'}`;
  if (Array.isArray(v)) return v.length ? v.map((i) => LET[i]).join(', ') : null;
  if (typeof v === 'number') return LET[v];
  return null;
}

export function ReviewRoom({
  roomId, me, members, questions, contexts, initialMessages, s,
}: {
  roomId: string;
  me: string;
  members: Member[];
  questions: Question[];
  contexts: Record<string, { title: L; body: L }>;
  initialMessages: Msg[];
  s: SocialDict;
}) {
  const { t, locale } = useI18n();
  const [supabase] = useState(() => createClient());
  const [msgs, setMsgs] = useState<Msg[]>(initialMessages);
  const [cur, setCur] = useState<{ s: Subject; p: number }>({ s: 'math', p: 1 });
  const [text, setText] = useState('');
  const [scope, setScope] = useState<'question' | 'general'>('question');
  const [sending, setSending] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const lastId = useRef(initialMessages.at(-1)?.id ?? 0);

  const byKey = useMemo(() => {
    const m = new Map<string, Question>();
    questions.forEach((q) => m.set(`${q.subject}:${q.position}`, q));
    return m;
  }, [questions]);
  const names = useMemo(() => new Map(members.map((m) => [m.user_id, m])), [members]);
  const finished = members.filter((m) => m.answers);

  // Әр тапсырманы неше мүше дұрыс шешті
  const solved = (q: Question) =>
    finished.filter((m) => scoreQuestion(q.kind, q.answer, m.answers?.[q.subject]?.[String(q.position)]) === maxPoints(q.kind)).length;

  const counts = useMemo(() => {
    const c = new Map<string, number>();
    msgs.forEach((m) => c.set(key(m.subject, m.position), (c.get(key(m.subject, m.position)) ?? 0) + 1));
    return c;
  }, [msgs]);

  // Жаңа хабарламалар: Realtime + 15 секунд сайын тексеру (Realtime қосылмаған жағдайға)
  useEffect(() => {
    const add = (rows: Msg[]) =>
      setMsgs((prev) => {
        const seen = new Set(prev.map((m) => m.id));
        const next = [...prev, ...rows.filter((r) => !seen.has(r.id))].sort((a, b) => a.id - b.id);
        lastId.current = next.at(-1)?.id ?? lastId.current;
        return next;
      });
    const ch = supabase
      .channel(`review:${roomId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'review_messages', filter: `room_id=eq.${roomId}` }, (p) => add([p.new as Msg]))
      .subscribe();
    const poll = setInterval(async () => {
      const { data } = await supabase.from('review_messages').select('id, user_id, subject, position, body, created_at')
        .eq('room_id', roomId).gt('id', lastId.current).order('id');
      if (data?.length) add(data as Msg[]);
    }, 15000);
    return () => {
      clearInterval(poll);
      supabase.removeChannel(ch);
    };
  }, [supabase, roomId]);

  const q = byKey.get(`${cur.s}:${cur.p}`);
  const thread = msgs.filter((m) => (scope === 'general' ? key(m.subject, m.position) === 'general' : m.subject === cur.s && m.position === cur.p));

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [thread.length, cur, scope]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    setSending(true);
    const row = { room_id: roomId, user_id: me, body, subject: scope === 'general' ? null : cur.s, position: scope === 'general' ? null : cur.p };
    const { data, error } = await supabase.from('review_messages').insert(row).select('id, user_id, subject, position, body, created_at').single();
    setSending(false);
    if (!error && data) {
      setText('');
      setMsgs((prev) => (prev.some((m) => m.id === data.id) ? prev : [...prev, data as Msg]));
      lastId.current = Math.max(lastId.current, data.id);
    }
  }

  const correctSet = (qq: Question) =>
    new Set<number>(qq.kind === 'multi' && Array.isArray(qq.answer) ? qq.answer : typeof qq.answer === 'number' ? [qq.answer] : []);

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <div className="space-y-4">
        {/* Тапсырмалар картасы */}
        <section className="card space-y-3 p-4">
          {(['math', 'geo'] as Subject[]).map((sub) => (
            <div key={sub}>
              <div className="mb-1 text-sm font-semibold">{t[sub]}</div>
              <div className="flex flex-wrap gap-1">
                {questions.filter((x) => x.subject === sub).map((x) => {
                  const n = solved(x);
                  const color = !finished.length ? 'bg-lav-100 dark:bg-night-700' : n === finished.length ? 'bg-emerald-200 dark:bg-emerald-900' : n === 0 ? 'bg-rose-200 dark:bg-rose-900' : 'bg-amber-200 dark:bg-amber-900';
                  const on = cur.s === sub && cur.p === x.position;
                  return (
                    <button
                      key={x.position}
                      onClick={() => { setCur({ s: sub, p: x.position }); setScope('question'); }}
                      className={`relative h-8 w-8 rounded-lg text-xs font-semibold ${color} ${on ? 'ring-2 ring-lav-600' : ''}`}
                    >
                      {x.position}
                      {counts.get(`${sub}:${x.position}`) ? <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-lav-600" /> : null}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          <p className="text-xs text-lav-500">{s.legend}</p>
        </section>

        {q && (
          <section className="card space-y-4 p-6">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="label-bar">{t[q.subject]} · {q.position}</span>
              <span className="chip">{q.difficulty}</span>
              {q.topic && <span className="text-lav-500">{q.topic}</span>}
              <span className="ml-auto text-lav-500">{s.solved_by}: {solved(q)} / {finished.length}</span>
            </div>
            {q.context_id && contexts[String(q.context_id)] && (
              <details className="rounded-xl bg-lav-50 p-3 text-sm dark:bg-night-700">
                <summary className="cursor-pointer font-semibold">📄 {pick(contexts[String(q.context_id)].title, locale)}</summary>
                <div className="mt-2"><RichText html={pick(contexts[String(q.context_id)].body, locale)} /></div>
              </details>
            )}
            <div className="text-lg"><RichText html={pick(q.body, locale)} /></div>
            {q.kind === 'match' && q.rows && (
              <ul className="space-y-1 text-sm">
                {q.rows.map((r, i) => (
                  <li key={i}><RichText html={pick(r, locale)} /> → <b>{Array.isArray(q.answer) ? q.answer[i] + 1 : '?'}</b></li>
                ))}
              </ul>
            )}
            <ol className="space-y-1.5">
              {q.options.map((o, i) => {
                const ok = q.kind === 'match' ? false : correctSet(q).has(i);
                const pickers = finished.filter((m) => {
                  const v = m.answers?.[q.subject]?.[String(q.position)];
                  return q.kind === 'match' ? false : Array.isArray(v) ? v.includes(i) : v === i;
                });
                return (
                  <li key={i} className={`flex items-center gap-3 rounded-xl border px-3 py-2 ${ok ? 'border-emerald-400 bg-emerald-50 dark:bg-emerald-950' : 'border-lav-100 dark:border-night-600'}`}>
                    <span className="font-mono text-lav-500">{q.kind === 'match' ? i + 1 : LET[i]}</span>
                    <span className="flex-1"><RichText html={pick(o, locale)} /></span>
                    <span className="flex -space-x-2">
                      {pickers.map((m) => <span key={m.user_id} title={fullName(m)}><Avatar url={m.avatar_url} name={fullName(m)} size={24} /></span>)}
                    </span>
                    {ok && <span className="text-xs text-emerald-700 dark:text-emerald-300">✓</span>}
                  </li>
                );
              })}
            </ol>

            <div>
              <h4 className="text-sm font-bold">{s.their_answers}</h4>
              <ul className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
                {members.map((m) => {
                  const v = m.answers?.[q.subject]?.[String(q.position)];
                  const pts = m.answers ? scoreQuestion(q.kind, q.answer, v) : null;
                  const label = !m.answers ? s.not_finished : fmtAnswer(q, v) ?? s.no_answer;
                  return (
                    <li key={m.user_id} className="flex items-center gap-2">
                      <Avatar url={m.avatar_url} name={fullName(m)} size={22} />
                      <span className="flex-1 truncate">{fullName(m)}{m.user_id === me ? ' ★' : ''}</span>
                      <span className={pts === null ? 'text-lav-400' : pts === maxPoints(q.kind) ? 'text-emerald-600' : pts > 0 ? 'text-amber-600' : 'text-rose-600'}>
                        {label}{pts !== null && ` (${pts}/${maxPoints(q.kind)})`}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>

            {q.explanation && pick(q.explanation, locale) && (
              <div className="rounded-xl bg-lav-50 p-3 text-sm dark:bg-night-700">
                <b>{s.explanation}:</b> <RichText html={pick(q.explanation, locale)} />
              </div>
            )}
          </section>
        )}
      </div>

      {/* Чат */}
      <aside className="card flex h-[70vh] flex-col p-4 lg:sticky lg:top-24">
        <div className="flex gap-1">
          <button onClick={() => setScope('question')} className={scope === 'question' ? 'chip !bg-lav-600 !text-white' : 'chip'}>
            {s.question_chat} ({t[cur.s]} {cur.p})
          </button>
          <button onClick={() => setScope('general')} className={scope === 'general' ? 'chip !bg-lav-600 !text-white' : 'chip'}>
            {s.general_chat} {counts.get('general') ? `(${counts.get('general')})` : ''}
          </button>
        </div>
        <div ref={listRef} className="mt-3 flex-1 space-y-3 overflow-y-auto pr-1">
          {thread.length === 0 && <p className="text-sm text-lav-500">{s.no_messages}</p>}
          {thread.map((m) => {
            const u = names.get(m.user_id);
            const mine = m.user_id === me;
            return (
              <div key={m.id} className={`flex gap-2 ${mine ? 'flex-row-reverse' : ''}`}>
                <Avatar url={u?.avatar_url} name={fullName(u)} size={28} />
                <div className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm ${mine ? 'bg-lav-600 text-white' : 'bg-lav-100 dark:bg-night-700'}`}>
                  {!mine && <div className="text-xs font-semibold opacity-70">{fullName(u)}</div>}
                  <div className="whitespace-pre-wrap break-words">{m.body}</div>
                  <div className="mt-0.5 text-[10px] opacity-60">{new Date(m.created_at).toLocaleTimeString(locale === 'ru' ? 'ru-RU' : 'kk-KZ', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Almaty' })}</div>
                </div>
              </div>
            );
          })}
        </div>
        <form onSubmit={send} className="mt-3 flex gap-2">
          <input value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} placeholder={s.write} className="input !py-2 text-sm" />
          <button className="btn-primary !px-4" disabled={sending || !text.trim()}>{s.send}</button>
        </form>
      </aside>
    </div>
  );
}
