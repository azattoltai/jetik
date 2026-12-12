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

export async function startPractice(formData: FormData) {
  const subject = String(formData.get('subject'));
  const topic = formData.get('topic') ? String(formData.get('topic')) : null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('start_practice', { p_subject: subject, p_topic: topic, p_n: 10 });
  if (error) redirect(`/practice?error=${encodeURIComponent(error.message)}`);
  redirect(`/practice/${data}`);
}
