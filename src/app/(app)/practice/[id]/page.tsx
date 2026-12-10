import { redirect } from 'next/navigation';
import { requireProfile } from '@/lib/auth';
import { PracticeRunner, type PracticePayload } from '@/components/PracticeRunner';

export const dynamic = 'force-dynamic';

export default async function PracticeRunPage(props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  const { supabase } = await requireProfile();
  const { data, error } = await supabase.rpc('get_practice', { p_session: id });
  if (error || !data) redirect('/practice');
  return <PracticeRunner data={data as PracticePayload} />;
}
