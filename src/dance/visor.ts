// The two leaves fold away as rigid pieces. Parts share only the central seam.
type Ink = CanvasRenderingContext2D;

function cut(ctx: Ink, shape: string, color: string | CanvasGradient, edge?: string, weight = 2) {
  const p = new Path2D(shape);
  ctx.fillStyle = color;
  ctx.fill(p);
  if (edge) {
    ctx.lineWidth = weight;
    ctx.strokeStyle = edge;
    ctx.stroke(p);
  }
}

function leaf(ctx: Ink) {
  const shell = 'M0 56 Q34 9 113 17 Q183 24 247 10 L320 0 L302 50 L272 85 Q232 128 142 128 Q71 121 0 158Z';
  ctx.save();
  ctx.translate(0, 6);
  cut(ctx, shell, '#070B1ADE');
  ctx.restore();
  const ivory = ctx.createLinearGradient(20, 22, 82, 138);
  ivory.addColorStop(0, '#FFF8E1');
  ivory.addColorStop(.43, '#BFE9FF');
  ivory.addColorStop(1, '#F2C14E');
  cut(ctx, shell, ivory, '#FFE08A', 4);
  ctx.save();
  ctx.clip(new Path2D(shell));
  cut(ctx, 'M0 54L70 78L0 161Z', '#0E1730');
  cut(ctx, 'M0 54L102 15L70 78Z', '#BFE9FF');
  cut(ctx, 'M0 160L70 78L118 136Z', '#F2C14E');
  cut(ctx, 'M70 78L103 15L156 54Z', '#FFE08A');
  cut(ctx, 'M100 13L167 15L156 54Z', '#FFF8E1');
  cut(ctx, 'M156 54L321 -2L165 18Z', '#0E1730');
  cut(ctx, 'M156 54L321 -2L257 62Z', '#FFF8E1');
  cut(ctx, 'M156 54L257 62L287 91L198 106Z', '#BFE9FF');
  cut(ctx, 'M163 135L201 89L240 132Z', '#F2C14E');
  cut(ctx, 'M89 75Q155 36 240 56Q203 107 125 95Z', '#F2C14E', '#FFE08A', 3);
  cut(ctx, 'M98 74Q156 44 227 60Q186 96 125 89Z', '#0E1730', '#F2C14E', 3);
  cut(ctx, 'M116 74Q163 55 207 64Q161 61 135 80Z', '#070B1A');
  for (let i = 0; i < 7; i++) {
    const x = 238 + i * 9;
    const y = 36 - i * 3.4;
    cut(ctx, `M${x} ${y-4}l4 4l-4 4l-4 -4Z`, '#FFE08A');
  }
  cut(ctx, 'M0 42V148L10 92Z', '#FFE08A');
  ctx.restore();
  // Half of the central star stays with each leaf on opening.
  cut(ctx, 'M0 1 L12 46 L42 32 L23 59 L56 68 L22 77 L35 104 L12 90 L0 138Z', '#F2C14E', '#FFE08A', 3);
  cut(ctx, 'M0 4L9 55L43 68L0 69Z', '#FFF8E1');
  cut(ctx, 'M0 69L43 68L9 76L0 133Z', '#BFE9FF');
  cut(ctx, 'M0 46L14 68L0 90Z', '#FFE08A');
}

export function visor(ctx: Ink, travel: number, art?: HTMLImageElement) {
  ctx.save();
  ctx.translate(500, 70);
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side * travel, 0);
    if (art) {
      ctx.drawImage(art, side < 0 ? 0 : 1024, 0, 1024, 512, side < 0 ? -320 : 0, 0, 320, 160);
    } else {
      ctx.scale(side, 1);
      leaf(ctx);
    }
    ctx.restore();
  }
  ctx.restore();
}

/** No picture: the paper mask. 'soon': the place stays free for a picture that is on its way. */
export function decorateTitles(seal?: HTMLImageElement | 'soon') {
  for (const mark of document.querySelectorAll<HTMLElement>('.display-mark')) {
    const emblem = document.createElement('canvas');
    emblem.width = 512;
    emblem.height = 128;
    const ctx = emblem.getContext('2d');
    if (!ctx) continue;
    if (seal && seal !== 'soon') ctx.drawImage(seal, 0, 0);
    else if (!seal) {
      ctx.scale(.78, .78);
      ctx.translate(-172, -68);
      visor(ctx, 0);
    }
    mark.replaceChildren(document.createElement('i'), emblem, document.createElement('i'));
  }
}
