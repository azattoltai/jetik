import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requireProfile } from '@/lib/auth';
import { getDict } from '@/lib/i18n/server';
import { socialDict } from '@/lib/i18n/social';
import { Avatar } from '@/components/Avatar';
import { Flash } from '@/components/admin/Flash';
import { ReviewRoom, type Member } from '@/components/social/ReviewRoom';
import { fullName, type L, type Question } from '@/lib/types';
import { inviteToReview, leaveReview } from '@/app/social-actions';
import { startAttempt } from '@/app/actions';

export const dynamic = 'force-dynamic';

type Payload = {
  room: { id: string; variant_id: number; variant_number: number; owner: string };
  unlocked: boolean;
  members: Member[];
  contexts: Record<string, { title: L; body: L }>;
  questions: Question[];
};

export default async function ReviewPage(props: { params: Promise<{ id: string }>; searchParams: Promise<{ err?: string }> }) {
  const { id } = await props.params;
  const sp = await props.searchParams;
  const { supabase, user } = await requireProfile();
  const { t, locale } = await getDict();
  const s = socialDict(locale);
  const { data, error } = await supabase.rpc('get_review', { p_room: id });
  if (error || !data) redirect('/friends');
  const p = data as Payload;

  const [{ data: msgs }, { data: fr }] = await Promise.all([
    supabase.from('review_messages').select('id, user_id, subject, position, body, created_at').eq('room_id', id).order('id').limit(500),
    supabase.rpc('my_friends'),
  ]);
  const inRoom = new Set(p.members.map((m) => m.user_id));
  const invitable = ((fr ?? []) as { user_id: string; first_name: string | null; last_name: string | null; status: string }[])
    .filter((f) => f.status === 'friend' && !inRoom.has(f.user_id));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/friends" className="btn-ghost !px-3">←</Link>
        <span className="label-bar">{s.room} · {t.variant} {p.room.variant_number}</span>
        <div className="flex -space-x-2">
          {p.members.map((m) => (
            <span key={m.user_id} title={`${fullName(m)}${m.total !== null ? ` — ${m.total}` : ''}`}><Avatar url={m.avatar_url} name={fullName(m)} size={32} /></span>
          ))}
        </div>
        <div className="flex-1" />
        {invitable.length > 0 && (
          <form action={inviteToReview} className="flex gap-2">
            <input type="hidden" name="room" value={id} />
            <select name="friend" className="input !w-auto !py-1.5 text-sm">
              {invitable.map((f) => <option key={f.user_id} value={f.user_id}>{fullName(f)}</option>)}
            </select>
            <button className="btn-outline !py-1.5">{s.invite}</button>
          </form>
        )}
        <form action={leaveReview}>
          <input type="hidden" name="room" value={id} />
          <button className="btn-ghost !py-1.5 text-xs">{s.leave}</button>
        </form>
      </div>
      <Flash err={sp.err} />

      <section className="card flex flex-wrap gap-4 p-4 text-sm">
        {p.members.map((m) => (
          <div key={m.user_id} className="flex items-center gap-2">
            <Avatar url={m.avatar_url} name={fullName(m)} size={28} />
            <span>{fullName(m)}</span>
            <b className="font-mono">{m.total ?? '—'}</b>
            {m.total !== null && <span className="text-xs text-lav-500">({t.math} {m.score_math} · {t.geo} {m.score_geo})</span>}
          </div>
        ))}
      </section>

      {p.unlocked ? (
        <ReviewRoom
          roomId={id}
          me={user.id}
          members={p.members}
          questions={p.questions}
          contexts={p.contexts}
          initialMessages={(msgs ?? []) as never}
          s={s}
        />
      ) : (
        <section className="card p-8 text-center">
          <p>{s.locked}</p>
          <form action={startAttempt} className="mt-4">
            <input type="hidden" name="variant_id" value={p.room.variant_id} />
            <button className="btn-primary">{s.locked_btn}</button>
          </form>
        </section>
      )}
    </div>
  );
}
