'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useI18n } from '@/lib/i18n/client';
import { Avatar } from '@/components/Avatar';

type Init = { first_name: string; last_name: string; avatar_url: string | null };

export function ProfileForm({ userId, email, initial }: { userId: string; email: string; initial: Init }) {
  const { t } = useI18n();
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const [first, setFirst] = useState(initial.first_name);
  const [last, setLast] = useState(initial.last_name);
  const [avatar, setAvatar] = useState(initial.avatar_url);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    if (!f.type.startsWith('image/')) return setMsg({ ok: false, text: t.file_bad_type });
    if (f.size > 2 * 1024 * 1024) return setMsg({ ok: false, text: t.file_too_big });
    setBusy(true);
    setMsg(null);
    const ext = (f.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
    const path = `${userId}/avatar-${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from('avatars').upload(path, f, { upsert: true, contentType: f.type });
    if (error) {
      setBusy(false);
      return setMsg({ ok: false, text: error.message });
    }
    const { data } = supabase.storage.from('avatars').getPublicUrl(path);
    const { error: e2 } = await supabase.from('profiles').update({ avatar_url: data.publicUrl }).eq('id', userId);
    setBusy(false);
    if (e2) return setMsg({ ok: false, text: e2.message });
    setAvatar(data.publicUrl);
    setMsg({ ok: true, text: t.saved_ok });
    router.refresh();
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const { error } = await supabase
      .from('profiles')
      .update({ first_name: first.trim(), last_name: last.trim() })
      .eq('id', userId);
    setBusy(false);
    if (error) return setMsg({ ok: false, text: error.message });
    setMsg({ ok: true, text: t.saved_ok });
    router.refresh();
    if (!initial.first_name || !initial.last_name) router.push('/dashboard');
  }

  return (
    <form onSubmit={save} className="mt-6 space-y-5">
      <div className="flex items-center gap-5">
        <Avatar url={avatar} name={`${first} ${last}`} size={88} />
        <div>
          <button type="button" disabled={busy} onClick={() => fileRef.current?.click()} className="btn-outline">
            {t.change_avatar}
          </button>
          <p className="mt-1.5 text-xs text-lav-500">{t.avatar_hint}</p>
          <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={onFile} />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-sm font-semibold">{t.first_name}</span>
          <input required maxLength={40} value={first} onChange={(e) => setFirst(e.target.value)} className="input" />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-semibold">{t.last_name}</span>
          <input required maxLength={40} value={last} onChange={(e) => setLast(e.target.value)} className="input" />
        </label>
      </div>
      <p className="text-sm text-lav-500">{email}</p>
      <div className="flex items-center gap-3">
        <button disabled={busy || !first.trim() || !last.trim()} className="btn-primary">{t.save}</button>
        {msg && <span className={`text-sm ${msg.ok ? 'text-emerald-600' : 'text-rose-600'}`}>{msg.text}</span>}
      </div>
    </form>
  );
}
