import { redirect } from 'next/navigation';
import Link from 'next/link';
import { requireProfile } from '@/lib/auth';
import { getDict } from '@/lib/i18n/server';
import { ExamRunner } from '@/components/ExamRunner';
import { Star } from '@/components/Star';
import { maxPoints, type AttemptPayload, type Subject } from '@/lib/types';
import { startPractice } from '@/app/actions';
import { createReview } from '@/app/social-actions';
import { socialDict } from '@/lib/i18n/social';
import { fullName } from '@/lib/types';

export const dynamic = 'force-dynamic';

const SECTIONS: [number, number][] = [[1, 25], [26, 30], [31, 35], [36, 40]];

export default async function ResultPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const { supabase } = await requireProfile();
  const { t, locale } = await getDict();
  const so = socialDict(locale);
  const { data, error } = await supabase.rpc('get_attempt', { p_attempt: params.id });
  if (error || !data) redirect('/variants');
  const p = data as AttemptPayload;
  if (!p.attempt.finished_at) redirect(`/test/${params.id}`);

  const { data: fr } = await supabase.rpc('my_friends');
  const friends = ((fr ?? []) as { user_id: string; first_name: string | null; last_name: string | null; status: string }[]).filter((f) => f.status === 'friend');

  const sec = (s: Subject, [a, b]: [number, number]) => {
    const qs = p.questions.filter((q) => q.subject === s && q.position >= a && q.position <= b);
    return `${qs.reduce((n, q) => n + (q.points ?? 0), 0)} / ${qs.reduce((n, q) => n + maxPoints(q.kind), 0)}`;
  };

  const byTopic = new Map<string, { subject: Subject; topic: string; e: number; m: number }>();
  p.questions.forEach((q) => {
    if (!q.topic) return;
    const k = q.subject + '|' + q.topic;
    const cur = byTopic.get(k) ?? { subject: q.subject, topic: q.topic, e: 0, m: 0 };
    cur.e += q.points ?? 0;
    cur.m += maxPoints(q.kind);
    byTopic.set(k, cur);
  });
  const topics = Array.from(byTopic.values()).sort((x, y) => x.e / x.m - y.e / y.m);

  return (
    <div className="space-y-8">
      <section className="card relative overflow-hidden p-7">
        <Star size={260} points={16} inner={0.55} className="pointer-events-none absolute -right-16 -top-16 text-lav-200 dark:text-night-700" />
        <div className="relative">
          <span className="label-bar">{t.variant} {p.attempt.variant_number}</span>
          <h1 className="mt-4 text-3xl font-bold text-lav-900 dark:text-white">{t.result_title}</h1>
          <div className="mt-3 font-display text-6xl font-bold text-lav-600 dark:text-lav-300">
            {p.attempt.total}<span className="text-2xl text-lav-400"> / 100</span>
          </div>
          <p className="mt-2 text-sm text-lav-700 dark:text-lav-200">{p.attempt.is_first ? t.result_first : t.result_not_first}</p>
        </div>
        <div className="relative mt-6 overflow-x-auto">
          <table className="w-full min-w-[520px] text-center text-sm">
            <thead>
              <tr className="bg-lav-100 dark:bg-night-700">
                <th className="rounded-l-lg p-2.5 text-left"></th>
                {SECTIONS.map(([a, b]) => <th key={a} className="p-2.5">{a}–{b}</th>)}
                <th className="rounded-r-lg p-2.5">{t.total}</th>
              </tr>
            </thead>
            <tbody>
              {(['math', 'geo'] as Subject[]).map((s) => (
                <tr key={s} className="border-b border-lav-100 dark:border-night-600">
                  <td className="p-2.5 text-left font-semibold">{t[s]}</td>
                  {SECTIONS.map((r) => <td key={r[0]} className="p-2.5">{sec(s, r)}</td>)}
                  <td className="p-2.5 font-bold">{s === 'math' ? p.attempt.score_math : p.attempt.score_geo} / 50</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="relative mt-5 flex flex-wrap gap-2">
          <Link href="/variants" className="btn-primary">{t.nav_variants}</Link>
          <Link href="/leaderboard" className="btn-outline">{t.lb_title}</Link>
        </div>
      </section>

      <section className="card p-6">
        <span className="label-bar">👥 {so.review_with_friends}</span>
        {friends.length === 0 ? (
          <p className="mt-3 text-sm text-lav-700/80 dark:text-lav-200/70">
            {so.need_friends} <Link href="/friends" className="underline">{so.title} →</Link>
          </p>
        ) : (
          <form action={createReview} className="mt-3 space-y-3">
            <p className="text-sm text-lav-700/80 dark:text-lav-200/70">{so.review_with_friends_d}</p>
            <input type="hidden" name="variant_id" value={p.attempt.variant_id} />
            <input type="hidden" name="back" value={`/result/${params.id}`} />
            <div className="flex flex-wrap gap-2">
              {friends.map((f) => (
                <label key={f.user_id} className="chip cursor-pointer gap-2 !py-1.5 has-[:checked]:!bg-lav-600 has-[:checked]:!text-white">
                  <input type="checkbox" name="friend" value={f.user_id} className="accent-lav-600" />
                  {fullName(f)}
                </label>
              ))}
            </div>
            <button className="btn-primary">{so.create_room}</button>
          </form>
        )}
      </section>

      <section className="card p-6">
        <span className="label-bar">{t.topics_in_test}</span>
        <div className="mt-4 grid gap-x-8 gap-y-3 md:grid-cols-2">
          {topics.map((x) => {
            const pct = Math.round((100 * x.e) / x.m);
            const bar = pct < 50 ? 'bg-rose-400' : pct < 80 ? 'bg-amber-400' : 'bg-emerald-500';
            return (
              <form key={x.subject + x.topic} action={startPractice} className="flex items-center gap-3">
                <input type="hidden" name="subject" value={x.subject} />
                <input type="hidden" name="topic" value={x.topic} />
                <div className="min-w-0 flex-1">
                  <div className="flex justify-between text-sm">
                    <span><span className="text-lav-500">{t[x.subject]} · </span>{x.topic}</span>
                    <span className="font-semibold">{x.e}/{x.m}</span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-lav-100 dark:bg-night-700">
                    <div className={`h-full rounded-full ${bar}`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
                {pct < 80 && <button className="btn-ghost !px-2 !py-1 text-xs">{t.practice_btn} →</button>}
              </form>
            );
          })}
        </div>
      </section>

      <section>
        <span className="label-bar mb-3">{t.result_review}</span>
        <div className="mt-3">
          <ExamRunner data={p} review />
        </div>
      </section>
    </div>
  );
}
