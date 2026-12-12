import Link from 'next/link';
import { requireProfile } from '@/lib/auth';
import { getDict, fmtDate } from '@/lib/i18n/server';
import { socialDict } from '@/lib/i18n/social';
import { Avatar } from '@/components/Avatar';
import { Flash } from '@/components/admin/Flash';
import { CopyCode } from '@/components/social/CopyCode';
import { fullName, type LeaderRow } from '@/lib/types';
import { addFriend, removeFriend, respondFriend } from '@/app/social-actions';

export const dynamic = 'force-dynamic';

type F = { user_id: string; first_name: string | null; last_name: string | null; avatar_url: string | null; status: 'friend' | 'incoming' | 'outgoing'; xp: number | null; week_points: number | null; last_active: string | null };
type R = { id: string; variant_number: number; created_at: string; members: number; messages: number; last_message_at: string | null };

export default async function FriendsPage(props: { searchParams: Promise<{ msg?: string; err?: string }> }) {
  const sp = await props.searchParams;
  const { supabase, user } = await requireProfile();
  const { t, locale } = await getDict();
  const s = socialDict(locale);
  const [{ data: me }, { data: fr }, { data: lb }, { data: rooms }] = await Promise.all([
    supabase.from('profiles').select('friend_code').eq('id', user.id).single(),
    supabase.rpc('my_friends'),
    supabase.rpc('friends_leaderboard', { p_offset: 0 }),
    supabase.rpc('my_reviews'),
  ]);
  const all = (fr ?? []) as F[];
  const friends = all.filter((f) => f.status === 'friend');
  const incoming = all.filter((f) => f.status === 'incoming');
  const outgoing = all.filter((f) => f.status === 'outgoing');
  const board = (lb ?? []) as LeaderRow[];
  const msg = sp.msg === 'sent' ? s.sent : sp.msg === 'accepted' ? s.accepted : sp.msg;

  const Person = ({ f, children }: { f: F; children?: React.ReactNode }) => (
    <li className="flex items-center gap-3 border-t border-lav-100 py-3 first:border-0 dark:border-night-600">
      <Avatar url={f.avatar_url} name={fullName(f)} size={40} />
      <div className="min-w-0 flex-1">
        <div className="font-semibold">{fullName(f) || '—'}</div>
        {f.status === 'friend' && (
          <div className="text-xs text-lav-500">
            {f.week_points ?? 0} {s.week_points} · {f.xp ?? 0} XP
            {f.last_active && <> · {s.last_active}: {fmtDate(f.last_active, locale)}</>}
          </div>
        )}
      </div>
      {children}
    </li>
  );

  return (
    <div className="space-y-6">
      <span className="label-bar">{s.title}</span>
      <Flash msg={msg} err={sp.err} />

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card p-6">
          <h2 className="font-bold">{s.my_code}</h2>
          <p className="mt-1 text-sm text-lav-700/80 dark:text-lav-200/70">{s.my_code_d}</p>
          <div className="mt-4"><CopyCode code={me?.friend_code ?? '—'} copy={s.copy} copied={s.copied} /></div>
        </section>
        <section className="card p-6">
          <h2 className="font-bold">{s.add}</h2>
          <form action={addFriend} className="mt-4 flex gap-2">
            <input name="code" required maxLength={8} placeholder={s.add_placeholder} className="input !py-2 font-mono uppercase" />
            <button className="btn-primary whitespace-nowrap">{s.add_btn}</button>
          </form>
        </section>
      </div>

      {incoming.length > 0 && (
        <section className="card p-6">
          <h2 className="font-bold">{s.incoming} ({incoming.length})</h2>
          <ul className="mt-2">
            {incoming.map((f) => (
              <Person key={f.user_id} f={f}>
                <form action={respondFriend}><input type="hidden" name="id" value={f.user_id} /><input type="hidden" name="accept" value="1" /><button className="btn-primary !py-1.5">{s.accept}</button></form>
                <form action={respondFriend}><input type="hidden" name="id" value={f.user_id} /><input type="hidden" name="accept" value="0" /><button className="btn-ghost !py-1.5">{s.decline}</button></form>
              </Person>
            ))}
          </ul>
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card p-6">
          <h2 className="font-bold">{s.friends} ({friends.length})</h2>
          {friends.length === 0 ? (
            <p className="mt-3 text-sm text-lav-500">{s.no_friends}</p>
          ) : (
            <ul className="mt-2">
              {friends.map((f) => (
                <Person key={f.user_id} f={f}>
                  <form action={removeFriend}><input type="hidden" name="id" value={f.user_id} /><button className="btn-ghost !px-2 !py-1 text-xs" title={s.remove}>✕</button></form>
                </Person>
              ))}
            </ul>
          )}
          {outgoing.length > 0 && (
            <>
              <h3 className="mt-5 text-sm font-bold text-lav-500">{s.outgoing}</h3>
              <ul>
                {outgoing.map((f) => (
                  <Person key={f.user_id} f={f}>
                    <form action={removeFriend}><input type="hidden" name="id" value={f.user_id} /><button className="btn-ghost !py-1 text-xs">{s.cancel}</button></form>
                  </Person>
                ))}
              </ul>
            </>
          )}
        </section>

        <section className="card p-6">
          <h2 className="font-bold">{s.friends_lb}</h2>
          <ol className="mt-2">
            {board.map((r) => (
              <li key={r.user_id} className={`flex items-center gap-3 rounded-xl px-2 py-2 ${r.user_id === user.id ? 'bg-lav-100 dark:bg-night-700' : ''}`}>
                <span className="w-6 text-center font-bold text-lav-500">{r.rank}</span>
                <Avatar url={r.avatar_url} name={fullName(r)} size={32} />
                <span className="flex-1">{fullName(r)}</span>
                <span className="font-mono font-bold">{r.points}</span>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <section className="card p-6">
        <h2 className="font-bold">{s.reviews}</h2>
        <p className="mt-1 text-sm text-lav-700/80 dark:text-lav-200/70">{s.reviews_d}</p>
        {((rooms ?? []) as R[]).length === 0 ? (
          <p className="mt-3 text-sm text-lav-500">{s.no_reviews}</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {((rooms ?? []) as R[]).map((r) => (
              <li key={r.id} className="flex items-center gap-3 text-sm">
                <span className="font-bold">{t.variant} № {r.variant_number}</span>
                <span className="text-lav-500">{r.members} {s.members} · {r.messages} {s.messages} · {fmtDate(r.last_message_at ?? r.created_at, locale)}</span>
                <div className="flex-1" />
                <Link href={`/review/${r.id}`} className="btn-outline !py-1.5">{s.open}</Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
