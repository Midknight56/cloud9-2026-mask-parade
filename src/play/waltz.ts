import type { Scene } from './phases.ts';

export type Beat = { note: number; at: number; length: number; gain: number };
export type MusicClock = Pick<Scene, 'phase' | 'act' | 'duration' | 'elapsed'>;

// Six bars at 120 BPM. Every act has the same rhythm, even when the cast or answers change.
const measures = {
  cue: [0, 3], track: [3, 7], answer: [10, 6], reveal: [16, 2],
} as const;
const lead = [57, 64, 60, 59, 64, 62, 57, 64, 60];
const onsets = [0, 1, 2, 2.5, 3, 4, 5, 5.5, 6];

export function waltz({ phase, act, duration, elapsed }: MusicClock): Beat[] {
  if (phase !== 'cue' && phase !== 'track' && phase !== 'answer' && phase !== 'reveal') return [];
  const [offset, count] = measures[phase];
  const step = duration / count / 1000;
  const chord = act % 2 ? [48, 55, 64] : [45, 52, 60];
  const notes: Beat[] = [];
  function schedule(beat: number, note: number, fraction: number, gain: number) {
    const at = beat * step - elapsed / 1000;
    // Tolerate the first frame crossing a beat, never replay elapsed beats on resume.
    if (at < -.045 || at >= (duration - elapsed) / 1000) return;
    const length = Math.min(fraction * step, (duration - elapsed) / 1000 - Math.max(0, at) - .022);
    if (length > .04) notes.push({ note, at: Math.max(0, at), length, gain });
  }
  for (let i = 0; i < count; i++) {
    const accent = (offset + i) % 3;
    schedule(i, chord[accent], accent ? .36 : .72, accent ? .42 : .8);
  }
  if (phase === 'track') {
    lead.forEach((note, index) => schedule(onsets[index], note + (act % 2 ? 3 : 0), .44, .86));
  }
  return notes.sort((a, b) => a.at - b.at);
}
