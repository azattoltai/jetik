'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';

const go = (path: string, key: 'msg' | 'err', v: string): never => redirect(`${path}${path.includes('?') ? '&' : '?'}${key}=${encodeURIComponent(v)}`);

export async function addFriend(f: FormData) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('add_friend', { p_code: String(f.get('code') ?? '') });
  revalidatePath('/friends');
  if (error) go('/friends', 'err', error.message);
  go('/friends', 'msg', data === 'accepted' ? 'accepted' : 'sent');
}

export async function respondFriend(f: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.rpc('respond_friend', { p_user: String(f.get('id')), p_accept: f.get('accept') === '1' });
  revalidatePath('/friends');
  if (error) go('/friends', 'err', error.message);
  if (f.get('accept') === '1') go('/friends', 'msg', 'accepted');
}

export async function removeFriend(f: FormData) {
  const supabase = await createClient();
  await supabase.rpc('remove_friend', { p_user: String(f.get('id')) });
  revalidatePath('/friends');
}

export async function createReview(f: FormData) {
  const variant = Number(f.get('variant_id'));
  const back = String(f.get('back') || '/friends');
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('create_review', { p_variant: variant, p_friends: f.getAll('friend').map(String) });
  if (error) go(back, 'err', error.message);
  redirect(`/review/${data}`);
}

export async function inviteToReview(f: FormData) {
  const room = String(f.get('room'));
  const supabase = await createClient();
  const { error } = await supabase.rpc('invite_to_review', { p_room: room, p_friend: String(f.get('friend')) });
  revalidatePath(`/review/${room}`);
  if (error) go(`/review/${room}`, 'err', error.message);
}

export async function leaveReview(f: FormData) {
  const supabase = await createClient();
  await supabase.rpc('leave_review', { p_room: String(f.get('room')) });
  revalidatePath('/friends');
  redirect('/friends');
}
