import type { Reward, WordResult } from '../types';

export interface LessonScore {
  correct: number;
  stars: number;
  total: number;
}

export function scoreLesson(results: readonly WordResult[]): LessonScore {
  let correct = 0;
  let stars = 0;
  // One result per word: a duplicate must never add a star or an extra slot.
  const seen = new Set<string>();
  const unique = results.filter((r) => !seen.has(r.wordId) && seen.add(r.wordId));
  for (const r of unique) {
    if (r.outcome === 'correct') {
      correct++;
      if (r.firstTry) stars++;
    }
  }
  return { correct, stars, total: unique.length };
}

/** R-RWD-1..3: 8–9 of 10 → panda, 10 of 10 → sparkly panda, else none. */
export function rewardFor(correct: number, total = 10): Reward {
  if (total >= 10 && correct >= total) return { kind: 'sparkly' };
  if (total >= 10 && correct >= 8) return { kind: 'panda' };
  return { kind: 'none' };
}
