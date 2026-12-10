import { cookies } from 'next/headers';
import { dictionaries } from './dict';
import type { Locale } from '@/lib/types';

export async function getLocale(): Promise<Locale> {
  return (await cookies()).get('lang')?.value === 'ru' ? 'ru' : 'kk';
}

export async function getDict() {
  const locale = await getLocale();
  return { locale, t: dictionaries[locale] };
}

export function fmtDate(d: string | Date, locale: Locale, withTime = true) {
  return new Intl.DateTimeFormat(locale === 'ru' ? 'ru-RU' : 'kk-KZ', {
    timeZone: 'Asia/Almaty',
    day: 'numeric',
    month: 'long',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  }).format(new Date(d));
}
