export type Locale = 'kk' | 'ru';
export type L = { kk: string; ru: string };
export type Subject = 'math' | 'geo';
export type Kind = 'single' | 'context' | 'match' | 'multi';

export type Profile = {
  id: string;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  role: 'student' | 'admin';
};

export type Question = {
  subject: Subject;
  position: number;
  kind: Kind;
  difficulty: 'A' | 'B' | 'C';
  topic: string | null;
  context_id: number | null;
  body: L;
  options: L[];
  rows: L[] | null;
  answer?: number | number[];
  explanation?: L | null;
  points?: number;
};

export type AnswerValue = number | number[];
export type Answers = Record<Subject, Record<string, AnswerValue>>;

export type AttemptPayload = {
  attempt: {
    id: string;
    variant_id: number;
    variant_number: number;
    started_at: string;
    deadline: string;
    finished_at: string | null;
    answers: Answers;
    score_math: number | null;
    score_geo: number | null;
    total: number | null;
    is_first: boolean;
    now: string;
  };
  contexts: Record<string, { title: L; body: L }>;
  questions: Question[];
};

export type LeaderRow = {
  rank: number;
  user_id: string;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  points: number;
  tests: number;
};

export function pick(l: L | null | undefined, locale: Locale): string {
  if (!l) return '';
  return (locale === 'ru' ? l.ru : l.kk) || l.kk || l.ru || '';
}

export function maxPoints(kind: Kind) {
  return kind === 'single' || kind === 'context' ? 1 : 2;
}

export function fullName(p: { first_name: string | null; last_name: string | null } | null | undefined) {
  if (!p) return '';
  return [p.first_name, p.last_name].filter(Boolean).join(' ');
}
