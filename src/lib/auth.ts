import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import type { Profile } from '@/lib/types';

export async function getUserProfile() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { supabase, user: null, profile: null as Profile | null };
  const { data: profile } = await supabase
    .from('profiles')
    .select('id, first_name, last_name, avatar_url, role')
    .eq('id', user.id)
    .single();
  return { supabase, user, profile: (profile as Profile | null) ?? null };
}

/** Кіру міндетті. Аты-жөні толтырылмаса, профиль бетіне жібереді. */
export async function requireProfile(opts: { allowIncomplete?: boolean } = {}) {
  const ctx = await getUserProfile();
  if (!ctx.user) redirect('/login');
  if (!opts.allowIncomplete && (!ctx.profile?.first_name || !ctx.profile?.last_name)) {
    redirect('/profile?setup=1');
  }
  return ctx as typeof ctx & { user: NonNullable<typeof ctx.user>; profile: Profile };
}

/** Келесі жаңа нұсқа: дүйсенбі/бейсенбі 09:00 Алматы (04:00 UTC) */
export function nextRelease(now = new Date()) {
  for (let i = 0; i <= 7; i++) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + i, 4, 0, 0));
    if (d > now && (d.getUTCDay() === 1 || d.getUTCDay() === 4)) return d;
  }
  return now;
}
