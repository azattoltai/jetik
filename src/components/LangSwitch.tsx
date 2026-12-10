'use client';

import { useRouter } from 'next/navigation';
import { useI18n } from '@/lib/i18n/client';

export function LangSwitch() {
  const { locale } = useI18n();
  const router = useRouter();
  function set(l: 'kk' | 'ru') {
    document.cookie = `lang=${l}; path=/; max-age=31536000; samesite=lax`;
    router.refresh();
  }
  return (
    <div className="flex rounded-full bg-lav-100 p-0.5 text-xs font-semibold dark:bg-night-700">
      {(['kk', 'ru'] as const).map((l) => (
        <button
          key={l}
          onClick={() => set(l)}
          className={`rounded-full px-2.5 py-1 transition ${locale === l ? 'bg-white text-lav-700 shadow dark:bg-lav-600 dark:text-white' : 'text-lav-500 dark:text-lav-300'}`}
        >
          {l === 'kk' ? 'ҚАЗ' : 'РУС'}
        </button>
      ))}
    </div>
  );
}
