'use client';

import { createContext, useContext } from 'react';
import { dictionaries, type Dict } from './dict';
import type { Locale } from '@/lib/types';

const Ctx = createContext<{ locale: Locale; t: Dict }>({ locale: 'kk', t: dictionaries.kk });

export function I18nProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return <Ctx.Provider value={{ locale, t: dictionaries[locale] }}>{children}</Ctx.Provider>;
}

export function useI18n() {
  return useContext(Ctx);
}
