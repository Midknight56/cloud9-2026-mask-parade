import { ACTS, makeDance, MOTIF_COUNT } from '../dist/dance/paths.js';
import { speedBound } from '../dist/dance/validate.js';

export const sizes = [[360,640],[360,800],[360,844],[390,844],[500,320],[540,360],[640,360],
  [844,390],[1024,768],[1280,600],[1280,720],[1366,768],[1440,900],[1440,960],[1920,1080]];

// Cache outer extents in unit columns. Pad every interval by the maximum
// distance to its nearest sample, including the cue lamp and moving boots.
export function sweep(act) {
  const count = ACTS[act].count, steps = 512;
  const top = Array(1000).fill(1000), bottom = Array(1000).fill(-1);
  for (let motif=0; motif<MOTIF_COUNT; motif++) for (let shift=0; shift<count; shift++) for (let offset=0; offset<count; offset++) {
    const dance = makeDance(act, {motif,shift,offset,cue:0});
    const pad = speedBound(dance) / (2 * steps);
    for (let j=0; j<=steps; j++) for (let i=0; i<count; i++) {
      const {x,y} = dance.position(i, j/steps);
      const column = Math.floor(x);
      top[column] = Math.min(top[column],y-52-pad);
      bottom[column] = Math.max(bottom[column],y+52+pad);
    }
  }
  return {top,bottom};
}

// Runs in the page. Do not share the production placement search.
export function auditShow({top,bottom}) {
  const box = node => node.getBoundingClientRect();
  const rect = s => box(document.querySelector(s));
  const field = rect('#marks');
  const sx = field.width/1000, sy = field.height/600;
  const issues = [];
  const name = n => n.id || n.className + (n.dataset.pick ?? n.dataset.number ?? n.getAttribute('aria-keyshortcuts') ?? '');
  const describe = (n,r) => [name(n), ...[r.x,r.y,r.width,r.height].map(x=>+x.toFixed(2))];
  const gap = (a,b) => Math.max(a.left-b.right,b.left-a.right,a.top-b.bottom,b.top-a.bottom);
  const visible = s => [...document.querySelectorAll(s)].filter(n => box(n).width && getComputedStyle(n).visibility !== 'hidden');
  const fixed = visible('.mast-logo,#pause,#play-mode,#timeline,#act-name,#scores,#dance-ticker,#play-footer,#selection-count,#outcome,#next-dance,#feedback,#confirm,#pick-bar');
  const marks = visible('.mark'), picks = visible('.pick'), buttons = visible('.mark,.pick,#pause,#confirm');
  if (!marks.length || marks.length !== picks.length) issues.push(['missing targets',marks.length,picks.length]);
  if (document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight) issues.push(['scroll']);
  const canvas = document.createElement('canvas').getContext('2d');
  for (const [i,node] of buttons.entries()) {
    const r = box(node);
    if (Math.min(r.left,r.top,innerWidth-r.right,innerHeight-r.bottom)<15.99) issues.push(['edge',describe(node,r)]);
    if (node.matches('.mark,.pick') && Math.min(r.width,r.height)<43.99) issues.push(['size',describe(node,r)]);
    for (const other of buttons.slice(i+1)) if (gap(r,box(other))<11.98) issues.push(['gap',describe(node,r),describe(other,box(other))]);
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const text = walker.currentNode, parent = text.parentElement;
      if (!text.data.trim() || parent.matches('.badge') || !box(parent).width) continue;
      const range = document.createRange();
      range.selectNodeContents(text);
      const line = range.getBoundingClientRect();
      const style = getComputedStyle(parent);
      canvas.font = style.font;
      canvas.letterSpacing = style.letterSpacing;
      const ink = canvas.measureText(style.textTransform==='uppercase' ? text.data.toUpperCase() : text.data);
      const baseline = line.top + (line.height + ink.fontBoundingBoxAscent - ink.fontBoundingBoxDescent)/2;
      const t = baseline - ink.actualBoundingBoxAscent, b = baseline + ink.actualBoundingBoxDescent;
      const slope = node.matches('.pick,#confirm') ? parseFloat(getComputedStyle(node).clipPath.match(/([.\d]+)px/)?.[1] ?? 0) : 0;
      const inset = Math.min(t-r.top,r.bottom-b,line.left-ink.actualBoundingBoxLeft-r.left-slope*(r.bottom-t)/r.height,
        r.right-line.left-ink.actualBoundingBoxRight-slope*(b-r.top)/r.height);
      if (inset < 7.95) issues.push(['ink',describe(node,r),text.data,+inset.toFixed(2)]);
    }
  }
  for (const row of visible('#dance-ticker li')) {
    if (box(row.lastElementChild).right > box(row).right - box(row).height*.15) issues.push(['clipped feed',describe(row,box(row))]);
  }
  const bodies = marks.map(n => {
    const x = field.left + parseFloat(n.style.left)*field.width/100;
    const y = field.top + parseFloat(n.style.top)*field.height/100;
    return {left:x-23*sx,right:x+23*sx,top:y-47*sy,bottom:y+47*sy};
  });
  for (const [i,n] of marks.entries()) {
    const card = picks[i];
    if (card?.getAttribute('aria-pressed') !== n.getAttribute('aria-pressed') || card?.disabled !== n.disabled) issues.push(['sync',i]);
  }
  for (const [i,n] of fixed.entries()) {
    const a = box(n);
    for (const other of fixed.slice(i+1)) if (gap(a,box(other))<-.01) issues.push(['panels',describe(n,a),describe(other,box(other))]);
    for (let x=0; x<1000; x++) {
      if (bottom[x]<0 || field.left+(x+55)*sx<a.left || field.left+(x-50)*sx>a.right) continue;
      if (field.top+top[x]*sy<a.bottom && field.top+bottom[x]*sy>a.top) {
        issues.push(['path',describe(n,a),x]); break;
      }
    }
  }
  for (const leader of visible('.mark u')) {
    const r = box(leader);
    for (const body of bodies) if (gap(r,body) < -.05) issues.push(['line over body',describe(leader,r),body]);
  }
  const labels = visible('.mark,.reveal-chip,.mark .badge');
  for (const [i,n] of labels.entries()) {
    const a=box(n);
    for (const other of [...labels.slice(i+1),...fixed]) {
      if (!n.contains(other) && gap(a,box(other))<0) issues.push(['label',describe(n,a),describe(other,box(other))]);
    }
    for (const [j,body] of bodies.entries()) if (gap(a,body)<=0) issues.push(['body',describe(n,a),j+1]);
  }
  return issues;
}
