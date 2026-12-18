import { loadPlates, type Plates } from './plates.ts';
import { decorateTitles, visor } from './visor.ts';
import type { Dance } from './paths.ts';
import { HEIGHT, SILHOUETTE_RADIUS, WIDTH, type Point } from './stage.ts';
import type { DanceResult } from '../play/score.ts';

type Context = CanvasRenderingContext2D;
export type StagePhase = 'curtain' | 'cue' | 'track' | 'answer' | 'reveal' | 'empty';
export const PERFORMER_SCALE = 1.1;
export interface Performer {
  center: Point;
  mask: 'open' | 'ivory' | 'gold';
  lantern: number;
  verdict: 'correct' | 'missed' | 'wrong' | '';
}
export interface StageFrame {
  phase: StagePhase;
  dancers: Performer[];
  ribbons: Point[][];
  time: number;
}

export function stageFrame(dance: Dance, phase: StagePhase, progress: number, result?: DanceResult): StageFrame {
  if (phase === 'curtain' || phase === 'empty') return { phase, dancers: [], ribbons: [], time: progress };
  const position = phase === 'cue' ? 0 : phase === 'track' ? progress : 1;
  const opens = phase === 'cue';
  const sealed = phase === 'reveal';
  const dancers = dance.marks.map((_, slot): Performer => {
    const lantern = opens || sealed ? dance.targets.indexOf(slot) + 1 : 0;
    const chosen = sealed && result?.chosen.includes(dance.floorNumbers[dance.destinations[slot]]);
    const verdict = sealed ? lantern ? chosen ? 'correct' : 'missed' : chosen ? 'wrong' : '' : '';
    return { center: dance.position(slot, position), mask: opens ? 'open' : sealed && lantern ? 'gold' : 'ivory', lantern, verdict };
  }).sort((a, b) => a.center.y - b.center.y || a.center.x - b.center.x);
  const ribbons = sealed ? dance.targets.map(slot => Array.from({ length: 70 }, (_, sample) => dance.position(slot, sample / 69))) : [];
  return { phase, dancers, ribbons, time: progress };
}

function path(ctx: Context, source: string, fill: string, stroke?: string, width = 1) {
  const shape = new Path2D(source);
  ctx.fillStyle = fill;
  ctx.fill(shape);
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.stroke(shape);
  }
}

function ellipse(ctx: Context, x: number, y: number, rx: number, ry: number, color: string | CanvasGradient) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

function line(ctx: Context, points: readonly Point[], stroke: string, width: number) {
  if (!points.length) return;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (const p of points.slice(1)) ctx.lineTo(p.x, p.y);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = width;
  ctx.stroke();
}

function gold(ctx: Context, x0: number, x1: number) {
  const gradient = ctx.createLinearGradient(x0, 0, x1, 0);
  gradient.addColorStop(0, '#48251a');
  gradient.addColorStop(.20, '#bb8541');
  gradient.addColorStop(.39, '#f9d493');
  gradient.addColorStop(.59, '#a46532');
  gradient.addColorStop(.79, '#f0bf65');
  gradient.addColorStop(1, '#4b2317');
  return gradient;
}

function backcloth(ctx: Context, quiet: boolean) {
  const backdrop = ctx.createRadialGradient(500, 260, 15, 500, 300, 500);
  backdrop.addColorStop(0, quiet ? '#4e1928' : '#6d283b');
  backdrop.addColorStop(.56, '#3c1025');
  backdrop.addColorStop(1, '#160915');
  ctx.fillStyle = backdrop;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  const runner = ctx.createLinearGradient(0, 230, 0, HEIGHT);
  runner.addColorStop(0, '#631d32');
  runner.addColorStop(.48, '#592137');
  runner.addColorStop(1, '#3c1927');
  path(ctx, 'M80 598 Q240 278 337 226 Q498 197 663 226 Q775 278 920 598 Z', '#180b16');
  ctx.fillStyle = runner;
  ctx.fill(new Path2D('M97 598 Q249 283 340 229 Q498 201 660 229 Q748 284 903 598 Z'));
  if (!quiet) {
    const pool = ctx.createRadialGradient(500, 292, 25, 500, 290, 334);
    pool.addColorStop(0, '#ffc27622');
    pool.addColorStop(1, '#e0b15e00');
    ctx.fillStyle = pool;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
  }
}

function filigree(ctx: Context, x: number, y: number) {
  ctx.save();
  ctx.translate(x, y);
  path(ctx, 'M-35 0 Q-27 -14 -13 -9 Q-8 -7 0 0 Q10 -13 19 -9 Q28 -7 35 0 Q25 -4 20 2 Q13 11 0 0 Q-12 11 -20 2 Q-25 -3 -35 0Z', '#a87844', '#e9c27c', 1);
  path(ctx, 'M-5 0 L0 -6 L5 0 L0 6Z', '#e8b970');
  ctx.restore();
}

function propCurtains(ctx: Context, quiet: boolean, drape?: HTMLImageElement) {
  for (const side of [1, -1]) {
    ctx.save();
    if (side < 0) { ctx.translate(WIDTH, 0); ctx.scale(-1, 1); }
    if (drape) {
      ctx.drawImage(drape, 0, 54, 128, 512);
    } else {
      const velvet = ctx.createLinearGradient(14, 50, 152, 166);
      velvet.addColorStop(0, '#2c0916');
      velvet.addColorStop(.21, '#7a2235');
      velvet.addColorStop(.50, '#bd4650');
      velvet.addColorStop(.71, '#621a35');
      velvet.addColorStop(1, '#270b19');
      ctx.fillStyle = velvet;
      ctx.fill(new Path2D('M0 5H148C137 82 102 141 98 200C94 282 107 327 105 370C115 440 131 492 108 565L0 590Z'));
      for (let i = 0; i < 10; i++) {
        const x = 19 + i * 12;
        path(ctx, `M${x} 13 Q${x - 18} 125 ${x * .56 + 15} 231 Q${x * .55 + 22} 377 ${x * .67 + 19} 555 Q${x * .68 + 27} 561 ${x * .68 + 26} 550 Q${x * .55 + 29} 371 ${x * .56 + 26} 240 Q${x - 8} 112 ${x + 3} 9 Z`, i % 2 ? '#fa9a6337' : '#21051b53');
      }
      path(ctx, 'M0 248 Q67 266 99 220 L100 233 Q70 283 0 264Z', '#552823', '#d79b58', 2);
      path(ctx, 'M85 234 Q115 235 102 284 L108 304Q99 321 88 304 L96 281 Q103 247 80 243Z', '#d9a959', '#fbe0a6', 1);
      for (let j = 0; j < 6; j++) {
        path(ctx, `M${91 + 2 * j} 299 L${94 + 2 * j} 317 L${95 + 2 * j} 301Z`, '#86471d');
      }
    }
    ctx.fillStyle = gold(ctx, 10, 28);
    ctx.fillRect(9, 25, 18, 547);
    ctx.fillStyle = '#f6c57264';
    ctx.fillRect(12, 32, 2, 538);
    for (let j = 0; j < 7; j++) {
      const y = 73 + j * 73;
      path(ctx, `M9 ${y} L18 ${y - 12} L28 ${y} L18 ${y + 12}Z`, '#3b1722', '#af814a', 2);
      ellipse(ctx, 18, y, 3, 4, '#e5ba77');
    }
    if (!quiet) {
      path(ctx, 'M27 15 Q37 48 59 55 Q22 53 27 15Z M28 44 Q44 66 70 63 Q45 80 28 44Z', '#e6b86e86');
    }
    ctx.restore();
  }
  const paint = ctx.createLinearGradient(0, 0, 0, 57);
  paint.addColorStop(0, '#914452');
  paint.addColorStop(.52, '#461328');
  paint.addColorStop(1, '#6e2637');
  ctx.fillStyle = paint;
  ctx.fill(new Path2D('M0 0H1000V29Q963 48 926 45Q882 69 831 42Q775 68 720 42Q667 64 607 39Q553 59 500 37Q448 59 393 39Q333 64 280 42Q225 68 169 42Q120 69 74 45Q37 48 0 29Z'));
  path(ctx, 'M29 30 Q300 13 476 28 L495 15 L500 4 L505 15 L524 28 Q700 13 971 30 L976 20 Q694 2 532 20 L500 0 L468 20 Q306 2 24 20Z', '#bd894d', '#d9ad67', 1);
  path(ctx, 'M474 16 L479 33 L500 48 L521 33 L526 16 L500 9Z', '#391323', '#d9ad67', 1);
  filigree(ctx, 500, 27);
  const apron = ctx.createLinearGradient(0, 570, 0, 600);
  apron.addColorStop(0, '#9d673c');
  apron.addColorStop(.16, '#e0b86f');
  apron.addColorStop(.27, '#542d25');
  apron.addColorStop(1, '#180b13');
  ctx.fillStyle = apron;
  ctx.fillRect(0, 571, WIDTH, 29);
  for (let n = 0; n <= 22; n++) {
    const x = 49 + n * 41;
    ellipse(ctx, x, 579, 12, 5, '#3a1720');
    path(ctx, `M${x - 10} 578 Q${x} 558 ${x + 10} 578Z`, '#ce9b54', '#f2c084', 1);
    ellipse(ctx, x, 573, 5.2, 2.8, '#fff0b4');
    if (quiet) continue;
    const wash = ctx.createRadialGradient(x, 574, 2, x, 574, 30);
    wash.addColorStop(0, '#ffbe6262');
    wash.addColorStop(1, '#ffbb5700');
    ellipse(ctx, x, 574, 28, 18, wash);
  }
}

function paperDancer(ctx: Context, mask: Performer['mask']) {
  path(ctx, 'M-10 5 L-26 18 L-23 27 L-13 24 L-10 32 L-1 31 L0 20 L3 31 L12 31 L15 23 L24 26 L27 16 L11 5Z', '#1c4c4e', '#102832', 1);
  path(ctx, 'M-15 26 L-11 35 L-21 38 L-24 35 L-19 31 L-18 26Z M10 28 L14 31 L22 33 L23 36 L18 38 L9 35 L7 30Z', '#2b1824', '#c28d53');
  path(ctx, 'M-15 -16 Q-20 -15 -26 -5 L-33 8 L-29 13 L-23 12 L-15 0Z M15 -16 Q20 -15 26 -5 L33 8 L29 13 L23 12 L15 0Z', '#386160', '#11252d', 1.1);
  path(ctx, 'M-32 6 L-22 10 L-24 15 L-34 12Z M32 6 L22 10 L24 15 L34 12Z', '#c99057', '#472a2c');
  path(ctx, 'M-11 -20 Q0 -20 11 -19 Q17 -17 19 -5 Q15 6 13 14 L20 26 Q8 28 1 23 L-20 26 L-13 12 Q-17 4 -19 -9Z', '#447b73', '#1c3540', 1.4);
  path(ctx, 'M-17 -13 L-6 -16 L-2 6 L-13 -2 L-18 11 L-20 8Z M17 -13 L6 -16 L2 6 L13 -2 L18 11 L20 8Z', '#b68a53', '#223d42', 1);
  path(ctx, 'M-15 -11 L-7 -14 L-4 1 L-10 -4Z M15 -11 L7 -14 L4 1 L10 -4Z', '#dbaa65');
  path(ctx, 'M-4 -17 L4 -17 L6 -8 L0 -2 L-5 -8Z', '#fff1c6');
  path(ctx, 'M-14 14 Q0 18 14 14 L16 20 Q0 24 -16 20Z', '#2d5356', '#bc965f', 1);
  path(ctx, 'M-12 22 L-16 25 M-8 22 L-10 25 M8 22 L10 25 M12 22 L16 25', '#a5baa9', '#a5baa9', 1);
  ellipse(ctx, 0, 12, 1.8, 1.8, '#f9d490');
  ellipse(ctx, 0, 6, 1.5, 1.5, '#f9d490');
  path(ctx, 'M-15 -31 L-10 -38 L-1 -40 L10 -38 L15 -32 L14 -23 L8 -16 L0 -14 L-9 -17 L-14 -23Z', mask === 'ivory' ? '#673d41' : '#985449', '#2d242b', 1.1);
  if (mask === 'ivory') {
    path(ctx, 'M-16 -32 Q-10 -38 -1 -35 Q9 -39 17 -31 L15 -20 L7 -15 L0 -13 L-9 -16 L-15 -22Z', '#f8e8c6', '#5a3437', 1.2);
    path(ctx, 'M-15 -32 Q-7 -31 0 -26 Q8 -31 15 -31 Q10 -34 0 -34 Q-10 -35 -15 -32Z', '#fff6db');
    path(ctx, 'M-12 -27 Q-7 -31 -3 -27 Q-6 -22 -12 -27Z M12 -27 Q7 -31 3 -27 Q6 -22 12 -27Z', '#281825');
    path(ctx, 'M-8 -19 Q0 -16 8 -19 L6 -17 L0 -15 L-6 -17Z', '#bf956e');
    path(ctx, 'M0 -36 L2 -33 L0 -29 L-2 -33Z', '#c69259');
  } else {
    path(ctx, 'M-15 -31 L-9 -39 L-2 -39 L1 -35 L12 -37 L16 -31 L9 -32 L7 -28 L0 -30 L-11 -27Z', '#282036');
    path(ctx, 'M-13 -29 L-7 -31 L-2 -29 L4 -31 L10 -28 L13 -24 L8 -17 L0 -14 L-8 -18Z', mask === 'gold' ? '#f4b96f' : '#d58e71');
    path(ctx, 'M-9 -26 Q-6 -27 -4 -25 M4 -25 Q6 -27 9 -26 M-3 -19 Q0 -16 4 -20', '#4d2e33', '#4d2e33', 1.3);
    if (mask === 'gold') {
      path(ctx, 'M-13 -34 L-9 -40 L-5 -34 L0 -40 L4 -34 L10 -40 L14 -34 L10 -30 L-11 -30Z', '#fff0ad', '#8c572c');
    }
  }
}

function lantern(ctx: Context, style: number, x: number, y: number, pulse: number) {
  ctx.save();
  ctx.translate(x, y);
  const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, 39);
  glow.addColorStop(0, style === 1 ? '#ffd48780' : '#fef9ad80');
  glow.addColorStop(1, '#ffd48800');
  ellipse(ctx, 0, 0, 40, 39, glow);
  ctx.strokeStyle = '#fff2ad';
  ctx.setLineDash(style === 1 ? [3, 5] : [1, 5]);
  ctx.beginPath();
  ctx.arc(0, 0, 30 + pulse * 2, 0, Math.PI * 2);
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.setLineDash([]);
  if (style === 1) {
    path(ctx, 'M0 -13 L11 0 L0 13 L-11 0Z', '#ffe091', '#fff6c5', 2);
    path(ctx, 'M0 -7 L7 0 L0 7 L-7 0Z', '#ac5128', '#b26329');
  } else {
    path(ctx, 'M-7 -11 L7 -11 L12 0 L7 11 L-7 11 L-12 0Z', '#fff5af', '#ffffd2', 2);
    path(ctx, 'M-1 -7 L3 -7 L-2 7 L-6 7Z M6 -7 L9 -7 L4 7 L1 7Z', '#796049');
  }
  ctx.restore();
}

const canvas = (width: number, height: number) => {
  const panel = document.createElement('canvas');
  panel.width = width;
  panel.height = height;
  return panel;
};

export class StageArt {
  private readonly scenery = canvas(WIDTH, HEIGHT);
  private readonly sprites: Record<Performer['mask'], HTMLCanvasElement> = {
    open: canvas(Math.ceil(76 * PERFORMER_SCALE), Math.ceil(86 * PERFORMER_SCALE)),
    ivory: canvas(Math.ceil(76 * PERFORMER_SCALE), Math.ceil(86 * PERFORMER_SCALE)),
    gold: canvas(Math.ceil(76 * PERFORMER_SCALE), Math.ceil(86 * PERFORMER_SCALE)),
  };
  private readonly context: Context;
  private quiet = false;
  private frozen = false;
  private nextSet?: Plates;
  private parts?: Plates;
  private cssWidth: number;
  private cssHeight: number;

  constructor(private readonly surface: HTMLCanvasElement) {
    const context = surface.getContext('2d', { alpha: false });
    if (!context) throw new Error('Canvas 2D unavailable');
    this.context = context;
    const initial = surface.getBoundingClientRect();
    this.cssWidth = initial.width;
    this.cssHeight = initial.height;
    new ResizeObserver(([entry]) => {
      this.cssWidth = entry.contentRect.width;
      this.cssHeight = entry.contentRect.height;
    }).observe(surface);
    this.paint();
    decorateTitles();
    void loadPlates().then(parts => {
      this.nextSet = parts;
      if (!this.frozen) this.enterLobby();
    });
  }

  enterLobby() {
    this.frozen = false;
    if (this.parts !== this.nextSet) {
      this.parts = this.nextSet;
      this.paint();
      decorateTitles(this.parts?.seal);
    }
  }

  freezeForTurn() { this.frozen = true; }

  private paint() {
    // Repeated sampling of a hardware-backed source can round a color differently
    // after readback. Use a stable raster for these small, rarely changed sources.
    const ctx = this.scenery.getContext('2d', { willReadFrequently: true })!;
    const parts = this.quiet ? undefined : this.parts;
    // Drawing a complete set into caches keeps image work out of tracking frames.
    backcloth(ctx, this.quiet);
    if (parts) ctx.drawImage(parts.stage, 0, 0, WIDTH, HEIGHT);
    propCurtains(ctx, this.quiet, parts?.drape);
    for (const mask of ['open', 'ivory', 'gold'] as const) {
      const ink = this.sprites[mask].getContext('2d', { willReadFrequently: true })!;
      ink.resetTransform();
      ink.clearRect(0, 0, this.sprites[mask].width, this.sprites[mask].height);
      ink.scale(PERFORMER_SCALE, PERFORMER_SCALE);
      ink.save();
      ink.beginPath();
      ink.arc(38, 43, (SILHOUETTE_RADIUS - 2.5) / PERFORMER_SCALE, 0, Math.PI * 2);
      ink.clip();
      if (parts) ink.drawImage(parts[mask], 0, 0, 76, 86);
      else {
        ink.translate(38, 43);
        // Leave room inside the validated silhouette for the common bob.
        ink.scale(.975, .975);
        paperDancer(ink, mask);
      }
      ink.restore();
    }
    this.surface.dataset.art = parts ? 'local' : 'drawn';
  }

  setQuiet(quiet: boolean) {
    if (quiet === this.quiet) return;
    this.quiet = quiet;
    this.paint();
  }

  draw(frame: StageFrame, seconds: number, preview?: Dance) {
    const ctx = this.context;
    const density = Math.min(1.65, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(this.cssWidth * density));
    const h = Math.max(1, Math.round(this.cssHeight * density));
    if (this.surface.width !== w) this.surface.width = w;
    if (this.surface.height !== h) this.surface.height = h;
    ctx.resetTransform();
    ctx.clearRect(0, 0, w, h);
    ctx.setTransform(w / WIDTH, 0, 0, h / HEIGHT, 0, 0);
    ctx.drawImage(this.scenery, 0, 0);
    if (frame.phase === 'curtain') this.curtain(ctx, frame.time);
    if (frame.ribbons.length) this.ribbons(ctx, frame.ribbons, frame.time);
    const bob = frame.phase === 'track' && !this.quiet ? Math.sin(seconds * 26) * 1.25 : 0;
    for (const performer of frame.dancers) {
      const { x, y } = performer.center;
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, SILHOUETTE_RADIUS, 0, Math.PI * 2);
      ctx.clip();
      ellipse(ctx, x, y + 29 * PERFORMER_SCALE, 33 * PERFORMER_SCALE, 8 * PERFORMER_SCALE, '#190d20a0');
      ctx.restore();
      if (frame.phase === 'cue' && performer.lantern) {
        lantern(ctx, performer.lantern, x + 33 * PERFORMER_SCALE, y - 24 * PERFORMER_SCALE, this.quiet ? 0 : Math.sin(seconds * 8));
      }
      if (performer.verdict) this.verdict(ctx, performer);
      ctx.drawImage(this.sprites[performer.mask], x - 38 * PERFORMER_SCALE, y - 43 * PERFORMER_SCALE + bob);
    }
    if (preview && frame.phase === 'answer') this.rehearsalMarks(ctx, preview);
  }

  private rehearsalMarks(ctx: Context, rehearsal: Dance) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 21px Georgia, serif';
    for (const [slot, mark] of rehearsal.marks.entries()) {
      ellipse(ctx, mark.x, mark.y + 42, 16, 16, '#271420');
      ellipse(ctx, mark.x, mark.y + 42, 14, 14, '#e1ae73');
      ctx.fillStyle = '#271420';
      ctx.fillText(String(rehearsal.floorNumbers[slot]), mark.x, mark.y + 42);
    }
    ctx.restore();
  }

  private curtain(ctx: Context, t: number) {
    const p = Math.max(0, Math.min(1, (t - .4) / .55));
    const travel = 500 * (this.quiet ? Number(p > 0) : p * p * (3 - 2 * p));
    if (travel >= 500) return;
    const width = 506 - travel;
    ctx.fillStyle = '#471429';
    if (travel < 34) ctx.fillRect(462, 34, 76, 533);
    for (const side of [1, -1]) {
      ctx.save();
      if (side < 0) { ctx.translate(WIDTH, 0); ctx.scale(-1, 1); }
      const sweep = ctx.createLinearGradient(76, 0, 76 + width, 0);
      sweep.addColorStop(0, '#520e29');
      sweep.addColorStop(.71, '#ad3d4b');
      sweep.addColorStop(1, '#641a34');
      ctx.fillStyle = sweep;
      ctx.fill(new Path2D(`M-45 34H${width + 28}Q${width - 28} 280 ${width + 27} 567H-45Z`));
      for (let n = .10; n < 1.0; n += .07) {
        path(ctx, `M${n * width} 39 Q${n * width - 67} 239 ${n * width + 6} 568 L${n * width + 15} 568 Q${n * width - 31} 247 ${n * width + 13} 39Z`, '#fd897f29');
      }
      ctx.strokeStyle = '#e8b674';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(width, 34);
      ctx.lineTo(width, 567);
      ctx.stroke();
      ctx.restore();
    }
    visor(ctx, travel, this.quiet ? undefined : this.parts?.visor);
  }

  private ribbons(ctx: Context, ribbons: Point[][], t: number) {
    const end = this.quiet ? 70 : Math.min(70, 4 + Math.round(t * 120));
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (const [index, ribbon] of ribbons.entries()) {
      const visible = ribbon.slice(0, end);
      line(ctx, visible, '#221420b0', 12);
      ctx.setLineDash(index === 0 ? [12, 7] : [2, 8]);
      line(ctx, visible, index === 0 ? '#fbb757' : '#fff1a5', 5);
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  private verdict(ctx: Context, performer: Performer) {
    const { x, y } = performer.center;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(PERFORMER_SCALE, PERFORMER_SCALE);
    const color = performer.verdict === 'wrong' ? '#ff9b94' : '#fae59d';
    ctx.beginPath();
    ctx.arc(0, 0, 43, 0, 2 * Math.PI);
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    if (performer.verdict === 'missed') ctx.setLineDash([4, 6]);
    ctx.stroke();
    ctx.setLineDash([]);
    ellipse(ctx, 32, 25, 13, 13, '#271521');
    if (performer.verdict === 'correct') line(ctx, [{ x: 25, y: 24 }, { x: 30, y: 29 }, { x: 40, y: 19 }], color, 2.8);
    if (performer.verdict === 'wrong') {
      line(ctx, [{ x: 28, y: 21 }, { x: 36, y: 29 }], color, 2.8);
      line(ctx, [{ x: 36, y: 21 }, { x: 28, y: 29 }], color, 2.8);
    }
    if (performer.verdict === 'missed') ellipse(ctx, 32, 25, 3.4, 3.4, color);
    ctx.restore();
  }
}
