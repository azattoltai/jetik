import { redirect } from 'next/navigation';
import { requireProfile } from '@/lib/auth';
import { ExamRunner } from '@/components/ExamRunner';
import type { AttemptPayload } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function TestPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const { supabase } = await requireProfile();
  const { data, error } = await supabase.rpc('get_attempt', { p_attempt: params.id });
  if (error || !data) redirect('/variants');
  const payload = data as AttemptPayload;
  if (payload.attempt.finished_at) redirect(`/result/${params.id}`);
  return <ExamRunner data={payload} />;
}
