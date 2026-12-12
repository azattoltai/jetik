import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

/** Барлық белсенді сұрақтарды импорт форматында жүктеп алу (тек әкімші) */
export async function GET() {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('admin_export');
  if (error) return NextResponse.json({ error: error.message }, { status: 403 });
  const date = new Date().toISOString().slice(0, 10);
  return new NextResponse(JSON.stringify(data, null, 1), {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'content-disposition': `attachment; filename="jetik-questions-${date}.json"`,
    },
  });
}
