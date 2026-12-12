'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

type Labels = { login: string; password: string; submit: string; wrong: string; notAdmin: string };

export function AdminLoginForm({ labels }: { labels: Labels }) {
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr('');
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) {
      setBusy(false);
      return setErr(labels.wrong);
    }
    // Аккаунт әкімші болмаса, бірден шығамыз
    const { data: ok } = await supabase.rpc('is_admin');
    if (!ok) {
      await supabase.auth.signOut();
      setBusy(false);
      return setErr(labels.notAdmin);
    }
    router.replace('/admin');
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="mt-6 space-y-3">
      <input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder={labels.login} className="input" />
      <input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder={labels.password} className="input" />
      {err && <p className="text-sm text-rose-600">{err}</p>}
      <button className="btn-primary w-full !py-3" disabled={busy}>{labels.submit}</button>
    </form>
  );
}
