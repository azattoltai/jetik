'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useI18n } from '@/lib/i18n/client';

export function LoginForm() {
  const { t } = useI18n();
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);

  async function google() {
    setErr('');
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) setErr(error.message);
  }

  async function sendCode(e?: React.FormEvent) {
    e?.preventDefault();
    setBusy(true);
    setErr('');
    const { error } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: true } });
    setBusy(false);
    if (error) return setErr(error.message);
    setStep('code');
    setCooldown(60);
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr('');
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'email' });
    setBusy(false);
    if (error) return setErr(error.message);
    router.replace('/dashboard');
    router.refresh();
  }

  return (
    <div className="mt-6">
      <button onClick={google} className="btn-outline w-full !py-3">
        <svg width="18" height="18" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
        {t.login_google}
      </button>

      <div className="my-6 flex items-center gap-3 text-xs uppercase tracking-widest text-lav-400">
        <div className="h-px flex-1 bg-lav-200 dark:bg-night-600" />
        {t.login_or}
        <div className="h-px flex-1 bg-lav-200 dark:bg-night-600" />
      </div>

      {step === 'email' ? (
        <form onSubmit={sendCode} className="space-y-3">
          <label className="block text-sm font-semibold">{t.login_email}</label>
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="input" placeholder="name@mail.kz" autoComplete="email" />
          <button disabled={busy || !email} className="btn-primary w-full !py-3">{t.login_send_code}</button>
        </form>
      ) : (
        <form onSubmit={verify} className="space-y-3">
          <p className="text-sm text-lav-700 dark:text-lav-200">{t.login_code_sent}<b>{email}</b></p>
          <label className="block text-sm font-semibold">{t.login_code}</label>
          <input
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={8}
            required
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            className="input text-center font-mono text-2xl tracking-[0.5em]"
          />
          <button disabled={busy || code.length < 6} className="btn-primary w-full !py-3">{t.login_verify}</button>
          <div className="flex justify-between text-sm">
            <button type="button" className="text-lav-600 hover:underline dark:text-lav-300" onClick={() => { setStep('email'); setCode(''); }}>
              {t.login_change_email}
            </button>
            <button type="button" disabled={cooldown > 0 || busy} className="text-lav-600 hover:underline disabled:opacity-50 dark:text-lav-300" onClick={() => sendCode()}>
              {cooldown > 0 ? `${t.login_resend_in}${cooldown}s` : t.login_resend}
            </button>
          </div>
        </form>
      )}
      {err && <p className="mt-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">{t.login_error}{err}</p>}
    </div>
  );
}
