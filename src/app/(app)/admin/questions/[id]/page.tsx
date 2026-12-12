import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getDict, fmtDate } from '@/lib/i18n/server';
import { adminDict } from '@/lib/i18n/admin';
import type { L } from '@/lib/types';
import { Flash } from '@/components/admin/Flash';
import { QuestionForm, type QuestionDraft } from '@/components/admin/QuestionForm';
import { deleteQuestion } from '../../actions';

export const dynamic = 'force-dynamic';

type SP = { copy?: string; subject?: string; kind?: string; difficulty?: string; topic?: string; context_id?: string; msg?: string; err?: string };
type Row = Omit<QuestionDraft, 'topic' | 'rows' | 'explanation'> & { topic: string | null; rows: L[] | null; explanation: L | null; last_used_at: string | null };

export default async function AdminQuestionEdit(props: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const { id } = await props.params;
  const sp = await props.searchParams;
  const supabase = await createClient();
  const { t, locale } = await getDict();
  const a = adminDict(locale);
  const isNew = id === 'new';
  const sourceId = isNew ? sp.copy : id;

  const cols = 'id, subject, kind, difficulty, topic, context_id, body, options, rows, answer, explanation, active, last_used_at';
  const [{ data: row }, { data: ctxRows }, { data: topicRows }, stats] = await Promise.all([
    sourceId ? supabase.from('questions').select(cols).eq('id', Number(sourceId)).maybeSingle() : Promise.resolve({ data: null }),
    supabase.from('contexts').select('id, subject, title, questions(count)').order('id', { ascending: false }),
    supabase.from('questions').select('topic').not('topic', 'is', null).limit(2000),
    !isNew ? supabase.rpc('admin_question_stats', { p_id: Number(id) }) : Promise.resolve({ data: null }),
  ]);
  if (!isNew && !row) notFound();
  const r = row as Row | null;

  const kind = (r?.kind ?? sp.kind ?? 'single') as QuestionDraft['kind'];
  const initial: QuestionDraft = r
    ? { ...r, id: isNew ? null : r.id, topic: r.topic ?? '', rows: r.rows ?? [], explanation: r.explanation ?? { kk: '', ru: '' } }
    : {
        id: null,
        subject: (sp.subject === 'geo' ? 'geo' : 'math'),
        kind,
        difficulty: (['A', 'B', 'C'].includes(sp.difficulty ?? '') ? sp.difficulty : 'A') as QuestionDraft['difficulty'],
        topic: sp.topic ?? '',
        context_id: sp.context_id ? Number(sp.context_id) : null,
        body: { kk: '', ru: '' },
        options: [],
        rows: [],
        answer: kind === 'multi' ? [] : kind === 'match' ? [0, 1] : 0,
        explanation: { kk: '', ru: '' },
        active: true,
      };

  const contexts = ((ctxRows ?? []) as unknown as { id: number; subject: string; title: L; questions: { count: number }[] }[]).map((c) => ({
    id: c.id,
    subject: c.subject,
    title: c.title,
    n: c.questions?.[0]?.count ?? 0,
  }));
  const topics = Array.from(new Set((topicRows ?? []).map((x) => x.topic as string))).sort((x, y) => x.localeCompare(y));
  const st = stats.data as { variants: number; answered: number; avg_pct: number | null } | null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/admin/questions" className="btn-ghost !px-3">{a.back}</Link>
        <h2 className="text-xl font-bold">{isNew ? a.create_question : `${a.edit_question} #${id}`}</h2>
        <div className="flex-1" />
        {!isNew && (
          <>
            <Link href={`/admin/questions/new?copy=${id}`} className="btn-outline">{a.duplicate}</Link>
            <form action={deleteQuestion}>
              <input type="hidden" name="id" value={id} />
              <button className="btn-danger" title={a.delete_confirm}>{a.delete}</button>
            </form>
          </>
        )}
      </div>
      <Flash msg={sp.msg} err={sp.err} />
      {st && (
        <div className="flex flex-wrap gap-4 text-sm text-lav-700/80 dark:text-lav-200/70">
          <span>{a.used_in}: <b>{st.variants}</b></span>
          <span>{a.answered}: <b>{st.answered}</b></span>
          <span>{a.avg_pct}: <b>{st.avg_pct ?? '—'}{st.avg_pct !== null ? '%' : ''}</b></span>
          <span>{a.last_used}: <b>{r?.last_used_at ? fmtDate(r.last_used_at, locale) : a.never}</b></span>
        </div>
      )}
      <QuestionForm key={`${id}-${sp.msg ?? ''}`} initial={initial} contexts={contexts} topics={topics} a={a} labels={{ math: t.math, geo: t.geo }} />
    </div>
  );
}
