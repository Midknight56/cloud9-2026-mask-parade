import { SPREAD, stops } from './formation.ts';
import { FIGURE, PERFORMER_SCALE, standingSize } from './figure.ts';
import { lampCutout, lampPositions, paperLamp } from './show-art.ts';
import { loadPlates, type Plates } from './plates.ts';
import { decorateTitles, visor } from './visor.ts';
import type { Dance } from './paths.ts';
import { HEIGHT, SILHOUETTE_RADIUS, WIDTH, type Point } from './stage.ts';
import type { DanceResult } from '../play/score.ts';

type Context = CanvasRenderingContext2D;
const PALETTE = {
  midnight: '#070B1A',
  navy: '#0E1730',
  steel: '#BFE9FF',
  gold: '#F2C14E',
  brightGold: '#FFE08A',
  ivory: '#FFF8E1',
} as const;
export type StagePhase = 'curtain' | 'cue' | 'track' | 'answer' | 'reveal' | 'empty';
export { PERFORMER_SCALE } from './figure.ts';
export interface Performer {
  number: number;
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
    return { number: dance.floorNumbers[dance.destinations[slot]], center: dance.position(slot, position), mask: opens ? 'open' : sealed && lantern ? 'gold' : 'ivory', lantern, verdict };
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
  gradient.addColorStop(0, PALETTE.navy);
  gradient.addColorStop(.20, PALETTE.gold);
  gradient.addColorStop(.39, PALETTE.ivory);
  gradient.addColorStop(.59, PALETTE.gold);
  gradient.addColorStop(.79, PALETTE.brightGold);
  gradient.addColorStop(1, PALETTE.navy);
  return gradient;
}

function backcloth(ctx: Context, quiet: boolean) {
  const backdrop = ctx.createRadialGradient(500, 260, 15, 500, 300, 500);
  backdrop.addColorStop(0, PALETTE.navy);
  backdrop.addColorStop(.56, PALETTE.navy);
  backdrop.addColorStop(1, PALETTE.midnight);
  ctx.fillStyle = backdrop;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  const runner = ctx.createLinearGradient(0, 230, 0, HEIGHT);
  runner.addColorStop(0, PALETTE.navy);
  runner.addColorStop(.48, PALETTE.navy);
  runner.addColorStop(1, PALETTE.midnight);
  path(ctx, 'M80 598 Q240 278 337 226 Q498 197 663 226 Q775 278 920 598 Z', PALETTE.midnight);
  ctx.fillStyle = runner;
  ctx.fill(new Path2D('M97 598 Q249 283 340 229 Q498 201 660 229 Q748 284 903 598 Z'));
  if (!quiet) {
    const pool = ctx.createRadialGradient(500, 292, 25, 500, 290, 334);
    pool.addColorStop(0, '#FFE08A22');
    pool.addColorStop(1, '#FFE08A00');
    ctx.fillStyle = pool;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
  }
}

function filigree(ctx: Context, x: number, y: number) {
  ctx.save();
  ctx.translate(x, y);
  path(ctx, 'M-35 0 Q-27 -14 -13 -9 Q-8 -7 0 0 Q10 -13 19 -9 Q28 -7 35 0 Q25 -4 20 2 Q13 11 0 0 Q-12 11 -20 2 Q-25 -3 -35 0Z', PALETTE.gold, PALETTE.brightGold, 1);
  path(ctx, 'M-5 0 L0 -6 L5 0 L0 6Z', PALETTE.ivory);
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
      velvet.addColorStop(0, PALETTE.midnight);
      velvet.addColorStop(.21, PALETTE.navy);
      velvet.addColorStop(.50, PALETTE.steel);
      velvet.addColorStop(.71, PALETTE.navy);
      velvet.addColorStop(1, PALETTE.midnight);
      ctx.fillStyle = velvet;
      ctx.fill(new Path2D('M0 5H148C137 82 102 141 98 200C94 282 107 327 105 370C115 440 131 492 108 565L0 590Z'));
      for (let i = 0; i < 10; i++) {
        const x = 19 + i * 12;
        path(ctx, `M${x} 13 Q${x - 18} 125 ${x * .56 + 15} 231 Q${x * .55 + 22} 377 ${x * .67 + 19} 555 Q${x * .68 + 27} 561 ${x * .68 + 26} 550 Q${x * .55 + 29} 371 ${x * .56 + 26} 240 Q${x - 8} 112 ${x + 3} 9 Z`, i % 2 ? '#BFE9FF24' : '#070B1A53');
      }
      path(ctx, 'M0 248 Q67 266 99 220 L100 233 Q70 283 0 264Z', PALETTE.navy, PALETTE.gold, 2);
      path(ctx, 'M85 234 Q115 235 102 284 L108 304Q99 321 88 304 L96 281 Q103 247 80 243Z', PALETTE.gold, PALETTE.ivory, 1);
      for (let j = 0; j < 6; j++) {
        path(ctx, `M${91 + 2 * j} 299 L${94 + 2 * j} 317 L${95 + 2 * j} 301Z`, PALETTE.brightGold);
      }
    }
    ctx.fillStyle = gold(ctx, 10, 28);
    ctx.fillRect(9, 25, 18, 547);
    ctx.fillStyle = '#FFE08A64';
    ctx.fillRect(12, 32, 2, 538);
    for (let j = 0; j < 7; j++) {
      const y = 73 + j * 73;
      path(ctx, `M9 ${y} L18 ${y - 12} L28 ${y} L18 ${y + 12}Z`, PALETTE.navy, PALETTE.gold, 2);
      ellipse(ctx, 18, y, 3, 4, PALETTE.brightGold);
    }
    if (!quiet) {
      path(ctx, 'M27 15 Q37 48 59 55 Q22 53 27 15Z M28 44 Q44 66 70 63 Q45 80 28 44Z', '#FFE08A86');
    }
    ctx.restore();
  }
  const paint = ctx.createLinearGradient(0, 0, 0, 57);
  paint.addColorStop(0, PALETTE.navy);
  paint.addColorStop(.52, PALETTE.midnight);
  paint.addColorStop(1, PALETTE.navy);
  ctx.fillStyle = paint;
  ctx.fill(new Path2D('M0 0H1000V29Q963 48 926 45Q882 69 831 42Q775 68 720 42Q667 64 607 39Q553 59 500 37Q448 59 393 39Q333 64 280 42Q225 68 169 42Q120 69 74 45Q37 48 0 29Z'));
  path(ctx, 'M29 30 Q300 13 476 28 L495 15 L500 4 L505 15 L524 28 Q700 13 971 30 L976 20 Q694 2 532 20 L500 0 L468 20 Q306 2 24 20Z', PALETTE.gold, PALETTE.brightGold, 1);
  path(ctx, 'M474 16 L479 33 L500 48 L521 33 L526 16 L500 9Z', PALETTE.midnight, PALETTE.gold, 1);
  filigree(ctx, 500, 27);
  const apron = ctx.createLinearGradient(0, 570, 0, 600);
  apron.addColorStop(0, PALETTE.gold);
  apron.addColorStop(.16, PALETTE.brightGold);
  apron.addColorStop(.27, PALETTE.navy);
  apron.addColorStop(1, PALETTE.midnight);
  ctx.fillStyle = apron;
  ctx.fillRect(0, 571, WIDTH, 29);
  for (let n = 0; n <= 22; n++) {
    const x = 49 + n * 41;
    ellipse(ctx, x, 579, 12, 5, PALETTE.midnight);
    path(ctx, `M${x - 10} 578 Q${x} 558 ${x + 10} 578Z`, PALETTE.gold, PALETTE.brightGold, 1);
    ellipse(ctx, x, 573, 5.2, 2.8, PALETTE.ivory);
    if (quiet) continue;
    const wash = ctx.createRadialGradient(x, 574, 2, x, 574, 30);
    wash.addColorStop(0, '#FFE08A62');
    wash.addColorStop(1, '#FFE08A00');
    ellipse(ctx, x, 574, 28, 18, wash);
  }
}

function paperDancer(ctx: Context, mask: Performer['mask']) {
  path(ctx, 'M-10 5 L-26 18 L-23 27 L-13 24 L-10 32 L-1 31 L0 20 L3 31 L12 31 L15 23 L24 26 L27 16 L11 5Z', PALETTE.navy, PALETTE.steel, 1);
  path(ctx, 'M-15 26 L-11 35 L-21 38 L-24 35 L-19 31 L-18 26Z M10 28 L14 31 L22 33 L23 36 L18 38 L9 35 L7 30Z', PALETTE.midnight, PALETTE.gold);
  path(ctx, 'M-15 -16 Q-20 -15 -26 -5 L-33 8 L-29 13 L-23 12 L-15 0Z M15 -16 Q20 -15 26 -5 L33 8 L29 13 L23 12 L15 0Z', PALETTE.navy, PALETTE.steel, 1.1);
  path(ctx, 'M-32 6 L-22 10 L-24 15 L-34 12Z M32 6 L22 10 L24 15 L34 12Z', PALETTE.gold, PALETTE.ivory);
  path(ctx, 'M-11 -20 Q0 -20 11 -19 Q17 -17 19 -5 Q15 6 13 14 L20 26 Q8 28 1 23 L-20 26 L-13 12 Q-17 4 -19 -9Z', PALETTE.navy, PALETTE.steel, 1.4);
  path(ctx, 'M-17 -13 L-6 -16 L-2 6 L-13 -2 L-18 11 L-20 8Z M17 -13 L6 -16 L2 6 L13 -2 L18 11 L20 8Z', PALETTE.gold, PALETTE.steel, 1);
  path(ctx, 'M-15 -11 L-7 -14 L-4 1 L-10 -4Z M15 -11 L7 -14 L4 1 L10 -4Z', PALETTE.brightGold);
  path(ctx, 'M-4 -17 L4 -17 L6 -8 L0 -2 L-5 -8Z', PALETTE.ivory);
  path(ctx, 'M-14 14 Q0 18 14 14 L16 20 Q0 24 -16 20Z', PALETTE.midnight, PALETTE.gold, 1);
  path(ctx, 'M-12 22 L-16 25 M-8 22 L-10 25 M8 22 L10 25 M12 22 L16 25', PALETTE.steel, PALETTE.steel, 1);
  ellipse(ctx, 0, 12, 1.8, 1.8, PALETTE.brightGold);
  ellipse(ctx, 0, 6, 1.5, 1.5, PALETTE.brightGold);
  path(ctx, 'M-15 -31 L-10 -38 L-1 -40 L10 -38 L15 -32 L14 -23 L8 -16 L0 -14 L-9 -17 L-14 -23Z', PALETTE.navy, PALETTE.gold, 1.1);
  if (mask === 'ivory') {
    path(ctx, 'M-16 -32 Q-10 -38 -1 -35 Q9 -39 17 -31 L15 -20 L7 -15 L0 -13 L-9 -16 L-15 -22Z', PALETTE.ivory, PALETTE.gold, 1.2);
    path(ctx, 'M-15 -32 Q-7 -31 0 -26 Q8 -31 15 -31 Q10 -34 0 -34 Q-10 -35 -15 -32Z', PALETTE.steel);
    path(ctx, 'M-12 -27 Q-7 -31 -3 -27 Q-6 -22 -12 -27Z M12 -27 Q7 -31 3 -27 Q6 -22 12 -27Z', PALETTE.midnight);
    path(ctx, 'M-8 -19 Q0 -16 8 -19 L6 -17 L0 -15 L-6 -17Z', PALETTE.gold);
    path(ctx, 'M0 -36 L2 -33 L0 -29 L-2 -33Z', PALETTE.brightGold);
  } else {
    path(ctx, 'M-15 -31 L-9 -39 L-2 -39 L1 -35 L12 -37 L16 -31 L9 -32 L7 -28 L0 -30 L-11 -27Z', PALETTE.navy);
    path(ctx, 'M-13 -29 L-7 -31 L-2 -29 L4 -31 L10 -28 L13 -24 L8 -17 L0 -14 L-8 -18Z', mask === 'gold' ? PALETTE.brightGold : PALETTE.steel);
    path(ctx, 'M-9 -26 Q-6 -27 -4 -25 M4 -25 Q6 -27 9 -26 M-3 -19 Q0 -16 4 -20', PALETTE.navy, PALETTE.navy, 1.3);
    if (mask === 'gold') {
      path(ctx, 'M-13 -34 L-9 -40 L-5 -34 L0 -40 L4 -34 L10 -40 L14 -34 L10 -30 L-11 -30Z', PALETTE.ivory, PALETTE.gold);
    }
  }
}

function lantern(ctx: Context, style: number, x: number, y: number, pulse: number) {
  ctx.save();
  ctx.translate(x, y);
  const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, 39);
  glow.addColorStop(0, '#FFE08A80');
  glow.addColorStop(1, '#FFE08A00');
  ellipse(ctx, 0, 0, 40, 39, glow);
  ctx.strokeStyle = PALETTE.brightGold;
  ctx.setLineDash(style === 1 ? [3, 5] : [1, 5]);
  ctx.beginPath();
  ctx.arc(0, 0, 30 + pulse * 2, 0, Math.PI * 2);
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.setLineDash([]);
  if (style === 1) {
    path(ctx, 'M0 -13 L11 0 L0 13 L-11 0Z', PALETTE.brightGold, PALETTE.ivory, 2);
    path(ctx, 'M0 -7 L7 0 L0 7 L-7 0Z', PALETTE.navy, PALETTE.gold);
  } else {
    path(ctx, 'M-7 -11 L7 -11 L12 0 L7 11 L-7 11 L-12 0Z', PALETTE.ivory, PALETTE.brightGold, 2);
    path(ctx, 'M-1 -7 L3 -7 L-2 7 L-6 7Z M6 -7 L9 -7 L4 7 L1 7Z', PALETTE.navy);
  }
  ctx.restore();
}

function floorLight(ctx: Context, x: number, y: number) {
  const glow = ctx.createRadialGradient(x, y, 2, x, y, 74);
  glow.addColorStop(0, '#FFE08A44');
  glow.addColorStop(.5, '#BFE9FF20');
  glow.addColorStop(1, '#FFE08A00');
  ellipse(ctx, x, y, 72, 22, glow);
}

function lightBeams(ctx: Context, seconds: number, quiet: boolean) {
  ctx.save();
  ctx.globalAlpha = .10;
  for (let index = 0; index < 3; index++) {
    const source = 170 + index * 330;
    const sweep = quiet ? 0 : Math.sin(seconds * .32 + index * 2.1) * 34;
    const gradient = ctx.createLinearGradient(source, 16, source + sweep, 510);
    gradient.addColorStop(0, '#BFE9FFAA');
    gradient.addColorStop(1, '#BFE9FF00');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.moveTo(source - 9, 16);
    ctx.lineTo(source + 9, 16);
    ctx.lineTo(source + sweep + 148, 510);
    ctx.lineTo(source + sweep - 148, 510);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// Pictures that take longer than this come too late: the drawn cast plays, so nobody waits forever.
const PICTURE_WAIT_MS = 20_000;

const canvas = (width: number, height: number) => {
  const panel = document.createElement('canvas');
  panel.width = width;
  panel.height = height;
  return panel;
};

export class StageArt {
  private readonly scenery = canvas(WIDTH * 2, HEIGHT * 2);
  private readonly sprites: Record<Performer['mask'], HTMLCanvasElement> = {
    open: canvas(Math.ceil(76 * PERFORMER_SCALE), Math.ceil(86 * PERFORMER_SCALE)),
    ivory: canvas(Math.ceil(76 * PERFORMER_SCALE), Math.ceil(86 * PERFORMER_SCALE)),
    gold: canvas(Math.ceil(76 * PERFORMER_SCALE), Math.ceil(86 * PERFORMER_SCALE)),
  };
  private readonly reflections: Record<Performer['mask'], HTMLCanvasElement> = {
    open: canvas(Math.ceil(76 * PERFORMER_SCALE), Math.ceil(86 * PERFORMER_SCALE)),
    ivory: canvas(Math.ceil(76 * PERFORMER_SCALE), Math.ceil(86 * PERFORMER_SCALE)),
    gold: canvas(Math.ceil(76 * PERFORMER_SCALE), Math.ceil(86 * PERFORMER_SCALE)),
  };
  private readonly context: Context;
  private lamps: HTMLCanvasElement[] = [];
  private quiet = false;
  private frozen = false;
  private nextSet?: Plates;
  private parts?: Plates;
  private awaited = true;
  /** Ends when the title has its cast: the real one, or the drawn one when a picture failed or is too late. */
  readonly settled: Promise<void>;
  constructor(private readonly surface: HTMLCanvasElement) {
    const context = surface.getContext('2d', { alpha: true });
    if (!context) throw new Error('Canvas 2D unavailable');
    this.context = context;
    this.paint();
    decorateTitles('soon');
    const pictures = loadPlates().then(parts => {
      this.nextSet = parts;
      this.castReady();
    });
    this.settled = Promise.race([pictures, new Promise<void>(resolve => setTimeout(resolve, PICTURE_WAIT_MS))]).then(() => this.castReady());
  }

  private castReady() {
    this.awaited = false;
    if (!this.nextSet) decorateTitles();
    if (!this.frozen) this.enterLobby();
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
    ctx.resetTransform();
    ctx.clearRect(0, 0, this.scenery.width, this.scenery.height);
    ctx.scale(2, 2);
    if (document.documentElement.dataset.layout !== 'bleed' || this.quiet) {
      backcloth(ctx, this.quiet);
      if (parts?.stage) ctx.drawImage(parts.stage, 0, 0, WIDTH, HEIGHT);
      propCurtains(ctx, this.quiet, parts?.drape);
    }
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

      const reflection = this.reflections[mask];
      const reflected = reflection.getContext('2d', { willReadFrequently: true })!;
      reflected.clearRect(0, 0, reflection.width, reflection.height);
      reflected.save();
      reflected.translate(0, reflection.height);
      reflected.scale(1, -1);
      reflected.drawImage(this.sprites[mask], 0, 0);
      reflected.restore();
      const fade = reflected.createLinearGradient(0, 0, 0, reflection.height);
      fade.addColorStop(0, 'rgba(255,255,255,.55)');
      fade.addColorStop(.87, 'rgba(255,255,255,0)');
      reflected.globalCompositeOperation = 'destination-in';
      reflected.fillStyle = fade;
      reflected.fillRect(0, 0, reflection.width, reflection.height);
      reflected.globalCompositeOperation = 'source-over';
    }
    this.lamps = parts ? [lampCutout(parts.diamond), lampCutout(parts.striped)] : [];
    this.surface.dataset.art = parts ? 'local' : 'drawn';
  }

  setQuiet(quiet: boolean) {
    if (quiet === this.quiet) return;
    this.quiet = quiet;
    this.paint();
  }

  draw(frame: StageFrame, seconds: number, preview?: Dance) {
    const ctx = this.context;
    // The first frame after a resize can arrive before resize observers.
    // Read the same field as the numbers before scaling the standing cast.
    const {width:cssWidth,height:cssHeight} = this.surface.getBoundingClientRect();
    const density = Math.min(1.65, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(cssWidth * density));
    const h = Math.max(1, Math.round(cssHeight * density));
    if (this.surface.width !== w) this.surface.width = w;
    if (this.surface.height !== h) this.surface.height = h;
    ctx.resetTransform();
    ctx.clearRect(0, 0, w, h);
    ctx.setTransform(w / WIDTH, 0, 0, h / HEIGHT, 0, 0);
    ctx.drawImage(this.scenery, 0, 0, WIDTH, HEIGHT);
    if (frame.phase === 'curtain' && (document.documentElement.dataset.layout !== 'bleed' || this.quiet)) this.curtain(ctx, frame.time);
    const standing = !preview && (frame.phase==='answer' || frame.phase==='reveal');
    const count = frame.dancers.length;
    const sizeOf = (actor: Performer) => standingSize(stops(count)[actor.number-1],cssWidth,count);
    const bearers = frame.dancers.filter(p=>p.lantern).sort((a,b)=>a.lantern-b.lantern);
    const hangLamps = () => {
      if (!frame.ribbons.length || !standing || this.quiet || !this.parts) return;
      const lamps = lampPositions(count,bearers.map(p=>p.number),cssWidth);
      lamps.forEach((lamp,i)=>paperLamp(ctx,this.lamps[i],i+1,lamp));
    };
    if (frame.ribbons.length) {
      this.ribbons(ctx, frame.ribbons, frame.time, standing ? bearers.map(p=>sizeOf(p).feet) : []);
      // Four and five dancer dances keep their lanterns in the aisle, behind the dancers.
      if (count !== 6) hangLamps();
    }
    if (standing) {
      for (const actor of frame.dancers) {
        const {x,y} = actor.center;
        const {width,height,feet} = sizeOf(actor);
        ellipse(ctx,x,y+feet,width*.5,height*.024,'#070B1A90');
        if (this.parts && !this.quiet) {
          ctx.drawImage(this.parts.portrait,x-width/2,y-height/2,width,height);
        } else {
          const sprite = this.sprites.ivory;
          ctx.drawImage(sprite, sprite.width*.22,0,sprite.width*.56,sprite.height,x-width/2,y-height/2,width,height);
        }
      }
      // Six dancer dances hang each lantern in front of its bearer's hip, so it is painted last.
      if (count === 6) hangLamps();
      return;
    }
    const fade = preview ? 1 : Math.min(1,6*(1-frame.time)/(1-SPREAD));
    const bob = frame.phase === 'track' && !this.quiet ? Math.sin(seconds * 26) * FIGURE.bob * fade*fade*(3-2*fade) : 0;
    if (preview || document.documentElement.dataset.layout !== 'bleed') lightBeams(ctx, seconds, this.quiet);
    // The title waits for its real cast. A stand-in there would change its face a moment later.
    if (preview && this.awaited && !this.quiet) return;
    for (const performer of frame.dancers) {
      const { x, y } = performer.center;
      floorLight(ctx, x, y + FIGURE.feet + bob);
      if (!this.quiet) {
        ctx.drawImage(this.reflections[performer.mask], x - FIGURE.width/2, y + FIGURE.reflection + bob, FIGURE.width, FIGURE.height);
      }
    }
    for (const performer of frame.dancers) {
      const { x, y } = performer.center;
      const sprite = this.sprites[performer.mask];
      const spriteY = y - 43 * PERFORMER_SCALE + bob;
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, SILHOUETTE_RADIUS, 0, Math.PI * 2);
      ctx.clip();
      ellipse(ctx, x, y + FIGURE.shadow.y, FIGURE.shadow.xRadius, FIGURE.shadow.yRadius, '#070B1A90');
      ctx.restore();
      if (frame.phase === 'cue' && performer.lantern) {
        lantern(ctx, performer.lantern, x + FIGURE.lamp.x, y + FIGURE.lamp.y, this.quiet ? 0 : Math.sin(seconds * 8));
      }
      if (preview && performer.verdict) this.verdict(ctx, performer);
      const {width,height} = FIGURE;
      ctx.drawImage(sprite, x - width / 2, spriteY - (height - sprite.height) / 2, width, height);
    }
    if (preview && frame.phase === 'answer') this.rehearsalMarks(ctx, preview);
  }

  private rehearsalMarks(ctx: Context, rehearsal: Dance) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 21px Georgia, serif';
    for (const [slot, mark] of rehearsal.marks.entries()) {
      ellipse(ctx, mark.x, mark.y + 42, 16, 16, PALETTE.midnight);
      ellipse(ctx, mark.x, mark.y + 42, 14, 14, PALETTE.gold);
      ctx.fillStyle = PALETTE.midnight;
      ctx.fillText(String(rehearsal.floorNumbers[slot]), mark.x, mark.y + 42);
    }
    ctx.restore();
  }

  private curtain(ctx: Context, t: number) {
    const p = Math.max(0, Math.min(1, (t - .4) / .55));
    const travel = 500 * (this.quiet ? Number(p > 0) : p * p * (3 - 2 * p));
    if (travel >= 500) return;
    const width = 506 - travel;
    ctx.fillStyle = PALETTE.midnight;
    if (travel < 34) ctx.fillRect(462, 34, 76, 533);
    for (const side of [1, -1]) {
      ctx.save();
      if (side < 0) { ctx.translate(WIDTH, 0); ctx.scale(-1, 1); }
      const sweep = ctx.createLinearGradient(76, 0, 76 + width, 0);
      sweep.addColorStop(0, PALETTE.midnight);
      sweep.addColorStop(.71, PALETTE.navy);
      sweep.addColorStop(1, PALETTE.navy);
      ctx.fillStyle = sweep;
      ctx.fill(new Path2D(`M-45 34H${width + 28}Q${width - 28} 280 ${width + 27} 567H-45Z`));
      for (let n = .10; n < 1.0; n += .07) {
        path(ctx, `M${n * width} 39 Q${n * width - 67} 239 ${n * width + 6} 568 L${n * width + 15} 568 Q${n * width - 31} 247 ${n * width + 13} 39Z`, '#BFE9FF20');
      }
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(width, 34);
      ctx.lineTo(width, 567);
      ctx.stroke();
      ctx.restore();
    }
    visor(ctx, travel, this.quiet ? undefined : this.parts?.visor);
  }

  private ribbons(ctx: Context, ribbons: Point[][], t: number, feet: number[]) {
    const end = this.quiet ? 70 : Math.min(70, 4 + Math.round(t * 120));
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (const [index, ribbon] of ribbons.entries()) {
      const visible = ribbon.slice(0, end).map(({x,y}) => ({x,y:y+FIGURE.feet}));
      if (end===70 && feet[index]) {
        const last = ribbon[end-1];
        visible.push({x:last.x,y:last.y+feet[index]});
      }
      const color = index ? '#EAF6FF' : PALETTE.brightGold;
      ctx.shadowColor = index ? PALETTE.steel : '#FFC24B';
      ctx.shadowBlur = this.quiet ? 0 : 10;
      line(ctx, visible, '#070B1A38', 8);
      ctx.setLineDash(index === 0 ? [17, 10] : [.65, 11]);
      line(ctx, visible, color, 5);
      ctx.setLineDash([]);
      const {x, y} = visible[0];
      ellipse(ctx, x, y, 10, 10, color);
      ellipse(ctx, x, y, 7, 7, PALETTE.midnight);
      ellipse(ctx, x, y, 3, 3, color);
    }
    ctx.restore();
  }

  private verdict(ctx: Context, performer: Performer) {
    const { x, y } = performer.center;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(PERFORMER_SCALE, PERFORMER_SCALE);
    const color = performer.verdict === 'wrong' ? PALETTE.steel : PALETTE.brightGold;
    ctx.beginPath();
    ctx.arc(0, 0, 43, 0, 2 * Math.PI);
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    if (performer.verdict === 'missed') ctx.setLineDash([4, 6]);
    ctx.stroke();
    ctx.setLineDash([]);
    ellipse(ctx, 32, 25, 13, 13, PALETTE.midnight);
    if (performer.verdict === 'correct') line(ctx, [{ x: 25, y: 24 }, { x: 30, y: 29 }, { x: 40, y: 19 }], color, 2.8);
    if (performer.verdict === 'wrong') {
      line(ctx, [{ x: 28, y: 21 }, { x: 36, y: 29 }], color, 2.8);
      line(ctx, [{ x: 36, y: 21 }, { x: 28, y: 29 }], color, 2.8);
    }
    if (performer.verdict === 'missed') ellipse(ctx, 32, 25, 3.4, 3.4, color);
    ctx.restore();
  }
}
