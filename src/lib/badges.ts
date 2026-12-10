import type { Locale } from './types';

export const BADGES: { code: string; icon: string; kk: [string, string]; ru: [string, string] }[] = [
  { code: 'first_test', icon: '🎯', kk: ['Алғашқы қадам', 'Бірінші тестті тапсыру'], ru: ['Первый шаг', 'Пройти первый тест'] },
  { code: 'tests_10', icon: '📚', kk: ['Табанды', '10 тест тапсыру'], ru: ['Упорство', 'Пройти 10 тестов'] },
  { code: 'score_80', icon: '⭐', kk: ['Жоғары балл', 'Бір тесттен 80+ балл алу'], ru: ['Высокий балл', 'Набрать 80+ за тест'] },
  { code: 'subject_50', icon: '🏅', kk: ['Пән шебері', 'Бір пәннен 50/50 алу'], ru: ['Мастер предмета', 'Набрать 50/50 по предмету'] },
  { code: 'streak_3', icon: '🔥', kk: ['Отты бастама', '3 күн қатарынан белсенді болу'], ru: ['Огонёк', '3 дня активности подряд'] },
  { code: 'streak_7', icon: '☄️', kk: ['Апталық серия', '7 күн қатарынан белсенді болу'], ru: ['Недельная серия', '7 дней активности подряд'] },
  { code: 'practice_10', icon: '💪', kk: ['Жаттықтырушы', '10 жаттығуды аяқтау'], ru: ['Тренер', 'Завершить 10 тренировок'] },
  { code: 'map_30', icon: '🌍', kk: ['Картограф', 'Бір ойында 30 ел табу'], ru: ['Картограф', 'Найти 30 стран за игру'] },
  { code: 'level_5', icon: '⚡', kk: ['5-деңгей', '5-деңгейге жету'], ru: ['5 уровень', 'Достичь 5 уровня'] },
  { code: 'top3', icon: '🏆', kk: ['Апта үздігі', 'Апталық үздік үштікке кіру'], ru: ['Лучший недели', 'Попасть в тройку недели'] },
];

export function badgeText(b: (typeof BADGES)[number], locale: Locale) {
  return locale === 'ru' ? b.ru : b.kk;
}

export type Game = {
  xp: number;
  level: number;
  level_start: number;
  level_next: number;
  streak: number;
  best_streak: number;
  active_today: boolean;
  badges: string[];
  map_best: Record<'1' | '2' | '5', number | null>;
};
