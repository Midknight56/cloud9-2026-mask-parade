import { ACTS, makeDance, MOTIF_COUNT } from '../dist/dance/paths.js';
import { speedBound } from '../dist/dance/validate.js';

export const sizes = [[360,640],[360,800],[360,844],[390,844],[500,320],[540,360],[640,360],
  [844,390],[1024,768],[1280,600],[1280,720],[1366,768],[1440,900],[1440,960],[1920,1080],
  [768,1024],[820,1180],[2560,1080],[1920,900],[1920,1200],[499,360],[500,360],
  [1065,720],[1066,720],[1280,599],[1280,675],[1280,676],[1441,811],[1000,800],[1001,800],[1244,720],[1245,720],[1280,699],[1280,700],[585,390],[586,390],[1280,980],[1280,979]];

// Every screen beside the live show: a 5 to 4 booth monitor, two nearly square windows and three phones on their side come on top.
export const screenSizes = [...sizes, [1280,1024], [1100,960], [960,950], [667,331], [800,290], [915,412]];

// Runs in the page. Two controls next to each other keep 12 px between them.
export function auditGaps(root) {
  const shown = node => node.getClientRects().length && getComputedStyle(node).visibility !== 'hidden';
  const controls = [...document.querySelectorAll(`${root} :is(button, a.button, select, input:not([type="checkbox"]))`)].filter(shown)
    .map(node => ({ name: node.id || node.textContent.trim(), box: node.getBoundingClientRect() }));
  const faults = [];
  controls.forEach((a, i) => controls.slice(i + 1).forEach(b => {
    const across = Math.max(a.box.left, b.box.left) - Math.min(a.box.right, b.box.right);
    const down = Math.max(a.box.top, b.box.top) - Math.min(a.box.bottom, b.box.bottom);
    const gap = Math.max(across, down);
    if (Math.min(across, down) < 0 && gap < 11.9) faults.push(`${gap.toFixed(0)} px between ${a.name} and ${b.name} at ${innerWidth} by ${innerHeight}`);
  }));
  return faults;
}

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
// `lamp` is the six dancer lantern rule: a lantern hangs `reach` body widths to the side of its bearer, `drop` body
// heights below the bearer's centre, and is `size` stage units wide. A test may pass a wrong rule to prove the audit
// still catches a lantern over a face, a tag or another dancer.
export function auditShow({top,bottom,lamp = {reach:.30,drop:.08,size:80}}) {
  const box = node => node.getBoundingClientRect();
  const rect = s => box(document.querySelector(s));
  const field = rect('#marks');
  const sx = field.width/1000, sy = field.height/600;
  const issues = [];
  const name = n => n.id || n.className + (n.dataset.pick ?? n.dataset.number ?? n.getAttribute('aria-keyshortcuts') ?? '');
  const describe = (n,r) => [name(n), ...[r.x,r.y,r.width,r.height].map(x=>+x.toFixed(2))];
  const gap = (a,b) => Math.max(a.left-b.right,b.left-a.right,a.top-b.bottom,b.top-a.bottom);
  const visible = s => [...document.querySelectorAll(s)].filter(n => box(n).width && getComputedStyle(n).visibility !== 'hidden');
  const fixed = visible('.mast-logo,#pause,#play-mode,#timeline,#act-name,#scores,#dance-ticker,#play-footer,#selection-count,#outcome,#next-dance,#bearers,#feedback,#confirm,#pick-bar');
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
  // A phase tab leans. Its word stays 4 px clear of both slanted ends and of the seconds beside it.
  const lean = Math.tan(Math.PI/10);
  for (const tab of visible('#timeline span')) {
    const r = box(tab), word = box(tab.querySelector('b')), time = box(tab.querySelector('em'));
    const half = (r.width - r.height*lean)/2 - word.height/2*lean, middle = (r.left+r.right)/2;
    const inset = Math.min(word.left-middle+half, (time.width ? time.left : middle+half)-word.right);
    if (inset<4) issues.push(['tab word',tab.textContent,+inset.toFixed(2)]);
  }
  for (const row of visible('#dance-ticker li')) {
    if (box(row.lastElementChild).right > box(row).right - box(row).height*.15) issues.push(['clipped feed',describe(row,box(row))]);
  }
  for (const group of ['#scores > div','#dance-ticker li']) {
    const rows = visible(group);
    if (rows.length===2 && gap(...rows.map(box))<11.98) issues.push(['siblings',group]);
  }
  const sizes = {4:[352,410,352,410],5:[410,352,436,352,410],6:[352,396,352,422,352,410]};
  const bodies = marks.map((n,i) => {
    const x = field.left + parseFloat(n.style.left)*field.width/100;
    const y = field.top + parseFloat(n.style.top)*field.height/100;
    const h = sizes[marks.length][i]*field.height/918*(marks.length===6?Math.min(1,field.width/370):1), w=h*267/758;
    return {left:x-w/2,right:x+w/2,top:y-h/2,bottom:y+h/2};
  });
  for (const [i,n] of marks.entries()) {
    const card = picks[i];
    if (card?.getAttribute('aria-pressed') !== n.getAttribute('aria-pressed') || card?.disabled !== n.disabled) issues.push(['sync',i]);
  }
  for (const [i,n] of fixed.entries()) {
    const a = box(n);
    for (const body of bodies) if (gap(a,body)<0) issues.push(['standing',describe(n,a),body]);
    for (const other of fixed.slice(i+1)) if (gap(a,box(other))<11.98) issues.push(['panels',describe(n,a),describe(other,box(other))]);
    for (let x=0; x<1000; x++) {
      if (bottom[x]<0 || field.left+(x+55)*sx<a.left || field.left+(x-50)*sx>a.right) continue;
      if (field.top+top[x]*sy<a.bottom && field.top+bottom[x]*sy>a.top) {
        issues.push(['path',describe(n,a),x]); break;
      }
    }
  }
  for (const leader of visible('.mark u')) {
    const r = box(leader);
    if (r.height>100 && field.width<530) issues.push(['distant number',describe(leader,r)]);
    // Test the rotated strip, not the empty corners of its enclosing box.
    const shape = new DOMMatrix(getComputedStyle(leader).transform);
    const x = (r.left+r.right - shape.c*leader.offsetHeight)/2;
    const y = (r.top+r.bottom - shape.d*leader.offsetHeight)/2;
    for (let t=0; t<leader.offsetHeight; t+=.25) {
      const px=x+t*shape.c, py=y+t*shape.d;
      for (const body of bodies) if (px>body.left-1 && px<body.right+1 && py>body.top-1 && py<body.bottom+1)
        issues.push(['line over body',describe(leader,r),body]);
    }
  }
  const labels = visible('.mark,.reveal-chip,.mark .badge');
  for (const n of [...labels,...fixed]) {
    const r=box(n);
    if (Math.min(r.left,r.top,innerWidth-r.right,innerHeight-r.bottom)<15.99) issues.push(['edge',describe(n,r)]);
  }
  const misses = visible('.pick.missed');
  if (misses.length !== visible('.pick.missed .pick-status,#bearers > span').length) issues.push(['missing verdict']);
  for (const n of misses) {
    const digits = n.querySelector('.pick-number'), word = n.querySelector('.pick-status');
    if (box(word).height && box(word).top < box(digits).top) issues.push(['status above number']);
  }
  for (const status of visible('.pick.missed .pick-status, #bearers')) {
    if (parseFloat(getComputedStyle(status).fontSize)<12 || !/bearer/i.test(status.textContent)) issues.push(['missed',describe(status,box(status))]);
  }
  for (const [i,n] of labels.entries()) {
    const a=box(n);
    for (const other of [...labels.slice(i+1),...fixed]) {
      if (!n.contains(other) && gap(a,box(other))<11.98) issues.push(['label',describe(n,a),describe(other,box(other))]);
    }
    for (const [j,body] of bodies.entries()) if (gap(a,body)<=0) issues.push(['body',describe(n,a),j+1]);
  }
  // The lanterns are painted on the stage, so measure them from the rule, never from the production search. Only
  // the six dancer reveal has hip lanterns. The one allowed contact is a lantern over the body of its own bearer.
  const allowed = [{what:'lantern',over:'the body of its own bearer'}];
  const bearers = marks.flatMap((n,i)=>n.classList.contains('found') || n.classList.contains('missed') ? [i] : []);
  if (marks.length===6 && bearers.length===2) {
    const near = Math.abs(bearers[0]-bearers[1])===1;
    const lanterns = bearers.map((i,k)=>{
      const b = bodies[i], w = b.right-b.left, h = b.bottom-b.top;
      const side = near ? Math.sign(i-bearers[1-k]) : i+1<=3 ? 1 : -1;
      const x = (b.left+b.right)/2 + side*lamp.reach*w, y = (b.top+b.bottom)/2 + lamp.drop*h, s = lamp.size*sx;
      return {number:i+1,left:x-.34*s,right:x+.34*s,top:y-s/2,bottom:y+s/2};
    });
    // A label that is on the page but has nowhere to stand is hidden, so nothing shows who was missed. Short and
    // phone layouts remove the labels on purpose (display none) and the pick cards say BEARER instead.
    for (const chip of document.querySelectorAll('.reveal-chip')) {
      if (box(chip).width && getComputedStyle(chip).visibility==='hidden') issues.push(['verdict label hidden',name(chip)]);
    }
    const tags = visible('.mark'), badges = visible('.mark .badge'), chips = visible('.reveal-chip');
    for (const lantern of lanterns) {
      const text = 'lantern '+lantern.number;
      if (lantern.left<field.left || lantern.right>field.right || lantern.top<field.top || lantern.bottom>field.bottom) issues.push([text+' outside the field']);
      for (const [j,body] of bodies.entries()) {
        const head = {left:body.left,right:body.right,top:body.top,bottom:body.top+.18*(body.bottom-body.top)};
        if (gap(lantern,head)<0) issues.push([text+' over a face',j+1]);
        const excused = j+1===lantern.number && allowed.some(contact=>contact.over==='the body of its own bearer');
        if (gap(lantern,body)<0 && !excused) issues.push([text+' over another dancer',j+1]);
      }
      for (const [what,list] of [['tag',tags],['check badge',badges],['verdict label',chips],['control',fixed]]) {
        for (const node of list) if (gap(lantern,box(node))<0) issues.push([text+' over a '+what,describe(node,box(node))]);
      }
      for (const leader of visible('.mark u')) {
        const r = box(leader), shape = new DOMMatrix(getComputedStyle(leader).transform);
        const x = (r.left+r.right - shape.c*leader.offsetHeight)/2, y = (r.top+r.bottom - shape.d*leader.offsetHeight)/2;
        for (let t=0; t<leader.offsetHeight; t+=.25) {
          const px = x+t*shape.c, py = y+t*shape.d;
          if (px>lantern.left && px<lantern.right && py>lantern.top && py<lantern.bottom) { issues.push([text+' over a leader line',describe(leader,r)]); break; }
        }
      }
    }
  }
  return issues;
}
