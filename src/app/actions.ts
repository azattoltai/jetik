'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect('/');
}

export async function startAttempt(formData: FormData) {
  const variantId = Number(formData.get('variant_id'));
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('start_attempt', { p_variant: variantId });
  if (error) redirect(`/variants?error=${encodeURIComponent(error.message)}`);
  redirect(`/test/${data}`);
}

export async function generateVariant() {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('admin_generate_variant');
  revalidatePath('/admin');
  redirect(`/admin?msg=${encodeURIComponent(error ? 'Қате: ' + error.message : `OK: variant id ${data}`)}`);
}

export async function importQuestions(formData: FormData) {
  const raw = String(formData.get('json') || '');
  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    redirect(`/admin?msg=${encodeURIComponent('JSON қате / Ошибка JSON')}`);
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('admin_import', { p: payload });
  revalidatePath('/admin');
  redirect(`/admin?msg=${encodeURIComponent(error ? 'Қате: ' + error.message : 'OK: ' + JSON.stringify(data))}`);
}

export async function toggleQuestion(formData: FormData) {
  const id = Number(formData.get('id'));
  const active = formData.get('active') === 'true';
  const supabase = await createClient();
  await supabase.from('questions').update({ active: !active }).eq('id', id);
  revalidatePath('/admin');
}

export async function startPractice(formData: FormData) {
  const subject = String(formData.get('subject'));
  const topic = formData.get('topic') ? String(formData.get('topic')) : null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('start_practice', { p_subject: subject, p_topic: topic, p_n: 10 });
  if (error) redirect(`/practice?error=${encodeURIComponent(error.message)}`);
  redirect(`/practice/${data}`);
}
