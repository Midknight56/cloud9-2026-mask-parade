import { TRACK_MS, type Performance } from '../dance/paths.ts';
import { scoreDance, tally, type DanceResult } from './score.ts';

export type Phase = 'curtain' | 'cue' | 'track' | 'answer' | 'reveal' | 'results' | 'expired';
export type Mode = 'ranked' | 'practice' | 'temporary';
export type Move = 'picked' | 'removed' | 'over' | 'locked' | 'ignored';
export interface Timing { cue: number; track: number; answer: number; reveal: number; }
export const READY_MS = 2000;
// Long enough to take out a phone and scan the code. A press starts the next guest at once.
export const RESULTS_MS = 15000;
export const INTERRUPT_MS = 10000;
// One picture moves the show by MAX_GAP at most. A longer stall than STALL_MS is a real break.
export const MAX_GAP = 250;
export const STALL_MS = 1000;
export const RANKED: Timing = { cue: 1500, track: TRACK_MS, answer: 3000, reveal: 1000 };
export const PRACTICE: Timing = { cue: 2400, track: 5600, answer: 5200, reveal: 1600 };
export const actDuration = (timing: Timing): number => timing.cue + timing.track + timing.answer + timing.reveal;

export interface Scene {
  phase: Phase;
  act: number;
  key: string;
  elapsed: number;
  duration: number;
}

export function sceneAt(elapsed: number, timing: Timing): Scene {
  const ends = READY_MS + 6 * actDuration(timing);
  if (elapsed < READY_MS) return { phase: 'curtain', act: 0, elapsed, duration: READY_MS, key: 'curtain' };
  if (elapsed >= ends) {
    const phase = elapsed < ends + RESULTS_MS ? 'results' : 'expired';
    return { phase, act: 5, elapsed: elapsed - ends, duration: RESULTS_MS, key: phase };
  }
  const act = Math.floor((elapsed - READY_MS) / actDuration(timing));
  let local = elapsed - READY_MS - act * actDuration(timing);
  for (const phase of ['cue', 'track', 'answer', 'reveal'] as const) {
    const duration = timing[phase];
    if (local < duration) return { phase, act, elapsed: local, duration, key: `${act}-${phase}` };
    local -= duration;
  }
  throw new Error('Show clock did not resolve');
}

export interface PlayEvent {
  ms: number;
  act: number;
  action: 'pick' | 'undo' | 'lock' | 'cutoff';
  floor?: number;
}

export class Show {
  readonly timing: Timing;
  readonly results: DanceResult[] = [];
  readonly log: PlayEvent[] = [];
  scene: Scene;
  elapsed = 0;
  chosen = new Set<number>();
  locked = false;
  interruptionAt: number | null = null;
  private unrankedNote = '';

  constructor(
    readonly performance: Performance,
    public mode: Mode,
    public anchor: number,
    readonly runId: string,
    readonly day: string,
  ) {
    if (mode === 'practice') this.unrankedNote = 'Unranked practice.';
    this.timing = mode === 'practice' ? PRACTICE : RANKED;
    this.scene = sceneAt(0, this.timing);
    if (mode === 'temporary') this.loseStorage();
  }

  private seal(act: number) {
    if (this.results[act]) return;
    const marks = this.scene.act === act ? [...this.chosen] : [];
    const answerStart = READY_MS + act * actDuration(this.timing) + this.timing.cue + this.timing.track;
    let answerMs = this.timing.answer;
    if (marks.length) {
      for (let index = this.log.length - 1; index >= 0; index--) {
        const event = this.log[index];
        if (event.act === act && (event.action === 'pick' || event.action === 'undo' || event.action === 'lock')) {
          answerMs = event.ms - answerStart;
          break;
        }
      }
    }
    this.results[act] = scoreDance(marks, this.performance.dances[act].answer, answerMs, this.timing.answer);
    this.record('cutoff', act);
  }

  advance(now: number) {
    if (this.interruptionAt !== null) return this.scene;
    this.elapsed = Math.max(this.elapsed, now - this.anchor);
    const next = sceneAt(this.elapsed, this.timing);
    if (this.scene.key !== next.key) {
      const sealCount = next.phase === 'reveal' ? next.act + 1
        : next.phase === 'results' || next.phase === 'expired' ? 6 : next.act;
      for (let act = this.results.length; act < sealCount; act++) this.seal(act);
      if (next.act !== this.scene.act || next.phase === 'results' || next.phase === 'expired') {
        this.chosen.clear();
        this.locked = false;
      }
    }
    this.scene = next;
    return next;
  }

  // A slow picture holds the show, so a slow PC skips no step and loses no rank.
  hold(now: number, last: number) {
    this.anchor += Math.max(0, now - last - MAX_GAP);
  }

  toggle(floor: number, key: string, now: number): Move {
    this.advance(now);
    const dance = this.performance.dances[this.scene.act];
    if (!this.accepts(key) || !Number.isInteger(floor) || floor < 1 || floor > dance.act.count) return 'ignored';
    if (this.chosen.delete(floor)) {
      this.record('undo', this.scene.act, floor);
      return 'removed';
    }
    if (this.chosen.size >= dance.act.lightCount) return 'over';
    this.chosen.add(floor);
    this.record('pick', this.scene.act, floor);
    return 'picked';
  }

  confirm(key: string, now: number): Move {
    this.advance(now);
    const dance = this.performance.dances[this.scene.act];
    if (!this.accepts(key) || this.chosen.size !== dance.act.lightCount) return 'ignored';
    this.locked = true;
    this.record('lock', this.scene.act);
    return 'locked';
  }

  loseStorage() {
    // A later lease outage affects the next turn, never a completed playbill.
    if (this.mode === 'practice' || this.scene.phase === 'results' || this.scene.phase === 'expired') return;
    this.mode = 'temporary';
    this.unrankedNote = 'Temporary result. The daily board is unavailable.';
  }

  interrupt(wallTime: number, reason = 'You paused the show.') {
    if (this.scene.phase === 'results' || this.scene.phase === 'expired' || this.interruptionAt !== null) return;
    this.interruptionAt = wallTime;
    // Further pauses must not replace the reason the original run lost rank.
    if (this.mode === 'ranked') this.unrankedNote = 'Unranked. ' + reason;
    this.mode = 'practice';
  }

  resume(now: number, wallTime: number): boolean {
    if (this.interruptionAt === null || this.abandoned(wallTime)) return false;
    this.anchor = now - this.elapsed;
    this.interruptionAt = null;
    return true;
  }

  abandoned(wallTime: number): boolean {
    return this.interruptionAt !== null && wallTime - this.interruptionAt >= INTERRUPT_MS;
  }

  summary() { return tally(this.results); }

  get resultNote(): string {
    if (this.unrankedNote) return this.unrankedNote;
    return this.canRank ? 'Sealing your playbill…' : 'No masks chosen. No daily place.';
  }

  get canRank(): boolean { return this.mode === 'ranked' && this.results.length === 6 && this.summary().supplied; }

  private accepts(key: string): boolean {
    return this.scene.phase === 'answer' && this.scene.key === key && !this.locked && this.interruptionAt === null;
  }

  private record(action: PlayEvent['action'], act: number, floor?: number) {
    // Keep a valid input inside its half-open answer window on replay.
    this.log.push({ ms: Math.floor(this.elapsed), act, action, floor });
  }
}
