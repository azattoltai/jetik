import type { AnswerValue, Kind } from './types';

/** supabase/migrations/0002_functions.sql → score_question функциясымен бірдей */
export function scoreQuestion(kind: Kind, answer: AnswerValue | undefined, given: AnswerValue | undefined | null): number {
  if (given === undefined || given === null || answer === undefined) return 0;
  if (kind === 'single' || kind === 'context') return typeof given === 'number' && given === answer ? 1 : 0;
  if (!Array.isArray(given) || !Array.isArray(answer)) return 0;
  if (kind === 'match') return (given[0] === answer[0] ? 1 : 0) + (given[1] === answer[1] ? 1 : 0);
  if (given.length === 0) return 0;
  const sel = new Set(given);
  const cor = new Set(answer);
  let err = 0;
  sel.forEach((x) => !cor.has(x) && err++);
  cor.forEach((x) => !sel.has(x) && err++);
  return err === 0 ? 2 : err === 1 ? 1 : 0;
}
