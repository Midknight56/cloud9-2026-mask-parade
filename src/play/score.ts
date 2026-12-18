export interface DanceResult {
  chosen: number[];
  correct: number[];
  hits: number;
  perfect: boolean;
  answerMs: number;
  bonus: number;
}

export function scoreDance(chosen: readonly number[], correct: readonly number[], answerMs = 3000, answerLength = 3000): DanceResult {
  const unique = [...new Set(chosen)].sort((a, b) => a - b);
  const hits = unique.filter(number => correct.includes(number)).length;
  const perfect = hits === correct.length && unique.length === correct.length;
  const measuredAnswerMs = Math.max(0, Math.min(answerLength, answerMs));
  const bonus = perfect && answerLength > 0 ? Math.floor(50 * (1 - measuredAnswerMs / answerLength)) : 0;
  return { chosen: unique, correct: [...correct], hits, perfect, answerMs: measuredAnswerMs, bonus };
}

export function tally(results: readonly DanceResult[]) {
  const hits = results.reduce((sum, result) => sum + result.hits, 0);
  const available = results.reduce((sum, result) => sum + result.correct.length, 0);
  const perfect = results.filter(result => result.perfect).length;
  const supplied = results.some(result => result.chosen.length > 0);
  const points = hits * 100;
  const bonus = results.reduce((sum, result) => sum + result.bonus, 0);
  const answerMs = results.reduce((sum, result) => sum + result.answerMs, 0);
  return { hits, available, perfect, supplied, points, bonus, total: points + bonus, answerMs };
}

export function replayTip(results: readonly DanceResult[]): string {
  if (results.every(result => result.perfect)) return 'You found every bearer. Try another cast for a fresh set of crossings.';
  if (results.filter(result => result.chosen.length === 0).length > 1) return 'Choose as soon as the floor numbers appear. Any masks you pick count when time runs out.';
  if (results.slice(0, 2).every(result => result.perfect)) return 'When two lanterns lift, keep the pair in view and follow the space between them.';
  return 'At the first close pass, follow the whole coat. The identical masks can pull your eyes off course.';
}
