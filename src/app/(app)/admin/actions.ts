'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import type { L } from '@/lib/types';

function back(path: string, res: { error?: { message: string } | null }, ok: string): never {
  const sep = path.includes('?') ? '&' : '?';
  redirect(`${path}${sep}${res.error ? 'err=' + encodeURIComponent(res.error.message) : 'msg=' + encodeURIComponent(ok)}`);
}

const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const loc = (f: FormData, k: string): L => ({ kk: str(f, `${k}_kk`), ru: str(f, `${k}_ru`) });

// ---------- Нұсқалар ----------
export async function generateVariant() {
  const supabase = await createClient();
  const res = await supabase.rpc('admin_schedule_variant', { p_publish_at: new Date().toISOString() });
  revalidatePath('/admin', 'layout');
  back('/admin/variants', res, 'OK');
}

/** datetime-local мәні Алматы уақытымен (UTC+5) берілген деп есептеледі */
function almaty(v: string) {
  return v ? new Date(`${v}:00+05:00`).toISOString() : new Date().toISOString();
}

export async function scheduleVariant(f: FormData) {
  const supabase = await createClient();
  const res = await supabase.rpc('admin_schedule_variant', { p_publish_at: almaty(str(f, 'publish_at')) });
  revalidatePath('/admin', 'layout');
  back('/admin/variants', res, 'OK');
}

export async function setVariantPublish(f: FormData) {
  const id = Number(f.get('id'));
  const supabase = await createClient();
  const res = await supabase.rpc('admin_set_variant_publish', { p_variant: id, p_publish_at: almaty(str(f, 'publish_at')) });
  revalidatePath('/admin', 'layout');
  back(`/admin/variants/${id}`, res, 'OK');
}

export async function deleteVariant(f: FormData) {
  const id = Number(f.get('id'));
  const supabase = await createClient();
  const res = await supabase.rpc('admin_delete_variant', { p_variant: id });
  revalidatePath('/admin', 'layout');
  if (res.error) back(`/admin/variants/${id}`, res, '');
  back('/admin/variants', res, 'OK');
}

// ---------- Сұрақтар ----------
export type SaveState = { error?: string };

/** useActionState арқылы шақырылады: қате болса, форма мәліметтері сақталады */
export async function saveQuestion(_prev: SaveState, f: FormData): Promise<SaveState> {
  const kind = str(f, 'kind');
  const n = kind === 'multi' ? 6 : 4;
  const options = Array.from({ length: n }, (_, i) => loc(f, `opt${i}`));
  let answer: number | number[];
  if (kind === 'multi') answer = f.getAll('answer_multi').map(Number).sort((x, y) => x - y);
  else if (kind === 'match') answer = [Number(f.get('answer_a')), Number(f.get('answer_b'))];
  else answer = f.get('answer') === null ? -1 : Number(f.get('answer'));
  const expl = loc(f, 'expl');
  const payload = {
    id: str(f, 'id') || null,
    subject: str(f, 'subject'),
    kind,
    difficulty: str(f, 'difficulty'),
    topic: str(f, 'topic'),
    context_id: kind === 'context' ? str(f, 'context_id') || null : null,
    body: loc(f, 'body'),
    options,
    rows: kind === 'match' ? [loc(f, 'row0'), loc(f, 'row1')] : null,
    answer,
    explanation: expl.kk || expl.ru ? expl : null,
    active: f.get('active') === 'on',
  };
  const supabase = await createClient();
  const res = await supabase.rpc('admin_save_question', { p: payload });
  if (res.error) return { error: res.error.message };
  revalidatePath('/admin', 'layout');
  if (f.get('then') === 'new') {
    const p = new URLSearchParams({ subject: payload.subject, kind, difficulty: payload.difficulty, topic: payload.topic, msg: `OK: #${res.data}` });
    if (payload.context_id) p.set('context_id', String(payload.context_id));
    redirect(`/admin/questions/new?${p}`);
  }
  redirect(`/admin/questions/${res.data}?msg=OK`);
}

export async function deleteQuestion(f: FormData) {
  const id = Number(f.get('id'));
  const supabase = await createClient();
  const res = await supabase.rpc('admin_delete_question', { p_id: id });
  revalidatePath('/admin', 'layout');
  if (res.data === 'deactivated') back(`/admin/questions/${id}`, res, 'OK: deactivated');
  back('/admin/questions', res, `OK: #${id} deleted`);
}

export async function toggleQuestion(f: FormData) {
  const id = Number(f.get('id'));
  const active = f.get('active') === 'true';
  const supabase = await createClient();
  await supabase.from('questions').update({ active: !active }).eq('id', id);
  revalidatePath('/admin/questions');
}

// ---------- Контекстер ----------
export async function saveContext(f: FormData) {
  const supabase = await createClient();
  const res = await supabase.rpc('admin_save_context', {
    p: { id: str(f, 'id') || null, key: str(f, 'key'), subject: str(f, 'subject'), title: loc(f, 'title'), body: loc(f, 'body') },
  });
  revalidatePath('/admin', 'layout');
  back('/admin/contexts', res, `OK: #${res.data}`);
}

// ---------- Пайдаланушылар ----------
export async function setRole(f: FormData) {
  const supabase = await createClient();
  const res = await supabase.rpc('admin_set_role', { p_user: str(f, 'id'), p_role: str(f, 'role') });
  revalidatePath('/admin/users');
  back(`/admin/users${str(f, 'q') ? '?q=' + encodeURIComponent(str(f, 'q')) : ''}`, res, 'OK');
}

// ---------- Импорт ----------
export async function importQuestions(f: FormData) {
  let payload: unknown;
  try {
    payload = JSON.parse(String(f.get('json') || ''));
  } catch {
    redirect(`/admin/import?err=${encodeURIComponent('JSON қате / Ошибка JSON')}`);
  }
  const supabase = await createClient();
  const res = await supabase.rpc('admin_import', { p: payload });
  revalidatePath('/admin', 'layout');
  back('/admin/import', res, 'OK: ' + JSON.stringify(res.data));
}
