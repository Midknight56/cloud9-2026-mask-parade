import { stops } from './dance/formation.ts';
import { standingBounds, standingSize } from './dance/figure.ts';
import { placeTags, placeVerdict, tagRow } from './dance/mark-layout.ts';
import { lampPositions, paintSparks } from './dance/show-art.ts';
import { INITIALS_MS, initialsOf, playbillLink, qrMatrix, QR_QUIET, type BoothConfig } from './booth/booth.ts';
import { isValidInitials, localDay, type Place } from './booth/store.ts';
import { type Dance } from './dance/paths.ts';
import { HEIGHT, WIDTH } from './dance/stage.ts';
import { type Scene, type Show } from './play/phases.ts';
import { replayTip } from './play/score.ts';
import { VERSION } from './version.ts';

export function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing screen element: ${id}`);
  return node as T;
}

export function onEnter(event: KeyboardEvent, press: () => void) {
  if (event.key !== 'Enter') return;
  event.preventDefault();
  // Key code 229: this Enter ends a typed Japanese or Chinese word. Safari says so only here.
  if (!event.repeat && !event.isComposing && event.keyCode !== 229) press();
}

export function versionTags(root: ParentNode = document) {
  root.querySelectorAll('.version').forEach(element => { element.textContent = VERSION; });
}

export function showLeaders(list: HTMLElement, places: Place[], count: number) {
  list.replaceChildren(...places.slice(0, count).map(place => {
    const li = document.createElement('li');
    const rank = document.createElement('span');
    rank.className = 'place';
    rank.textContent = String(place.rank).padStart(2, '0');
    const name = document.createElement('span');
    name.textContent = place.alias;
    if (place.alias.length > 3) name.className = 'long-name';
    const points = document.createElement('span');
    points.className = 'leader-score';
    points.textContent = place.points.toLocaleString('en');
    li.append(rank, name, points);
    return li;
  }));
}

export function maskLabels(dance: Dance): string[] {
  return Array.from({ length: dance.act.count }, (_, i) => `Mask ${i + 1}`);
}

function part(tag: string, text: string) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

const modeLabel = { ranked: 'Daily ranked show', practice: 'Unranked practice', temporary: 'Temporary results' };

export class Screens {
  readonly marks = byId('marks');
  readonly pickBar = byId('pick-bar');
  readonly danceTicker = byId('dance-ticker');
  readonly announcer = byId('announcer');
  readonly dialog = byId<HTMLDialogElement>('dialog');
  readonly confirm = byId<HTMLButtonElement>('confirm');
  readonly buttons = new Map<number, HTMLButtonElement>();
  private readonly pickButtons = new Map<number, HTMLButtonElement>();
  private readonly ticks = (['cue', 'track', 'answer', 'reveal'] as const).map(phase => {
    const node = document.createElement('span');
    node.dataset.phase = phase;
    node.append(part('b', phase), part('em', ''));
    return node;
  });
  private mode: Show['mode'] | null = null;
  private saveInitials?: (initials: string) => void;

  constructor() {
    const input = byId<HTMLInputElement>('initials-input');
    const save = byId<HTMLButtonElement>('initials-save');
    paintSparks(byId<HTMLCanvasElement>('sparks'));
    const observer = new ResizeObserver(() => this.fitMarkPositions());
    for (const target of [this.marks, byId('stage'), byId('scores')]) observer.observe(target);
    window.addEventListener('resize', () => this.fitMarkPositions(), { passive: true });
    document.fonts.addEventListener('loadingdone', () => this.fitMarkPositions());
    input.addEventListener('beforeinput', event => {
      const inputEvent = event as InputEvent;
      if (!inputEvent.inputType.startsWith('insert')) return;
      const text = inputEvent.data ?? inputEvent.dataTransfer?.getData('text/plain');
      if (text === undefined || text === null) return;
      const inserted = initialsOf(text);
      const start = input.selectionStart ?? input.value.length;
      const end = input.selectionEnd ?? start;
      const before = initialsOf(input.value.slice(0, start));
      const after = initialsOf(input.value.slice(end));
      if (inserted === text && before.length + inserted.length + after.length <= 3) return;
      event.preventDefault();
      const allowed = inserted.slice(0, Math.max(0, 3 - before.length - after.length));
      input.value = (before + allowed + after).slice(0, 3);
      const caret = before.length + allowed.length;
      input.setSelectionRange(caret, caret);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    input.addEventListener('input', () => {
      input.value = initialsOf(input.value);
      save.disabled = !isValidInitials(input.value);
    });
    const submit = () => {
      if (isValidInitials(input.value)) this.saveInitials?.(input.value);
    };
    save.addEventListener('click', submit);
    // The box is not in a form, so Enter needs its own listener.
    input.addEventListener('keydown', event => onEnter(event, submit));
  }

  idle(seat: 'owned' | 'spectator' | 'storage', available: boolean) {
    // The QR code stands on the stage, outside the score panel, so the title clears it by itself.
    this.clearResults();
    byId('game').dataset.screen = 'title';
    byId('title-panel').hidden = seat === 'spectator';
    byId('spectator-panel').hidden = seat !== 'spectator';
    byId('live-panel').hidden = true;
    byId('results-panel').hidden = true;
    byId('house-board').hidden = false;
    byId('help').hidden = false;
    byId('settings').hidden = false;
    byId('credits').hidden = false;
    byId('preview-footer').hidden = false;
    byId('play-footer').hidden = true;
    byId('stage-call').hidden = true;
    byId('stage-kicker').textContent = 'House preview';
    byId('act-name').textContent = 'The Opening Bow';
    byId('act-marker').textContent = '01 / 06';
    byId('timeline').replaceChildren();
    byId<HTMLButtonElement>('start').disabled = !available;
    byId<HTMLButtonElement>('practice').disabled = !available;
    byId('load-state').textContent = seat === 'storage' ? 'Local scores are unavailable. You can still play.' : available ? '' : 'Preparing the theatre…';
    this.clearMarks();
    this.clearPicks();
    this.clearTicker();
    this.announce('');
    this.mode = null;
  }

  start(show: Show) {
    this.clearResults();
    this.clearTicker();
    byId('game').dataset.screen = 'show';
    for (const name of ['title-panel', 'spectator-panel', 'results-panel', 'help', 'settings', 'credits', 'house-board', 'preview-footer']) byId(name).hidden = true;
    byId('live-panel').hidden = false;
    byId('play-footer').hidden = false;
    byId('timeline').replaceChildren(...this.ticks);
    byId('feedback').textContent = '';
    this.onPhase(show);
  }

  private clearResults() {
    byId('result-points').replaceChildren();
    byId('result-speed').textContent = '';
    byId('result-hits').textContent = '';
    byId('result-perfect').textContent = '';
    byId('result-day').textContent = 'Daily place';
    byId('result-rank').textContent = '—';
    byId('result-note').textContent = '';
    byId('result-tip').textContent = '';
    byId('tallies').replaceChildren();
    const qr = byId<HTMLCanvasElement>('playbill-qr');
    qr.width = 0;
    qr.height = 0;
    qr.style.removeProperty('width');
    qr.style.removeProperty('height');
    delete qr.dataset.link;
    delete qr.dataset.matrix;
    byId('playbill-qr-wrap').hidden = true;
  }

  onPhase(show: Show) {
    const { scene } = show;
    const dance = show.performance.dances[scene.act];
    byId('game').dataset.phase = scene.phase;
    byId('outcome').hidden = byId('next-dance').hidden = scene.phase !== 'reveal';
    for (const tick of this.ticks) {
      const key = tick.dataset.phase as keyof Show['timing'];
      tick.querySelector('em')!.textContent = key === 'reveal' ? '' : (show.timing[key] / 1000).toFixed(1);
    }
    const plural = dance.act.lightCount === 1 ? '' : 's';
    const call = byId('stage-call');
    call.hidden = scene.phase !== 'curtain';
    call.textContent = scene.phase === 'curtain' ? 'Curtain rising' : '';
    this.clearMarks();
    this.clearPicks();
    this.updateTicker(show);
    byId('selection-row').hidden = scene.phase !== 'answer';
    byId('stage-kicker').textContent = 'On stage';
    byId('act-name').replaceChildren('Dance 0' + (scene.act + 1) + ' / 06 · ', part('b', dance.act.name));
    byId('act-marker').textContent = `0${scene.act + 1} / 06`;
    if (this.mode !== show.mode) byId('play-mode').textContent = modeLabel[show.mode];
    this.mode = show.mode;

    const phase = byId('phase-title');
    const description = byId('phase-description');
    const feedback = byId('feedback');
    feedback.textContent = '';
    switch (scene.phase) {
      case 'curtain':
        phase.textContent = 'Places, please';
        description.textContent = 'Watch the stage for the first lantern.';
        this.announce('Curtain rising. Watch for the first lantern.');
        break;
      case 'cue':
        phase.textContent = dance.act.lightCount === 1 ? 'One lantern' : 'Two lanterns';
        description.textContent = `Spot the lit lantern${plural}.`;
        this.announce(`Dance ${scene.act + 1}. Find ${dance.act.lightCount} lantern${plural}.`);
        break;
      case 'track':
        phase.textContent = 'Follow the dance';
        description.textContent = `Keep your eye on the bearer${plural}.`;
        this.announce('The dancers have put on their masks.');
        break;
      case 'answer':
        phase.textContent = 'Pick their masks';
        description.textContent = `Choose ${dance.act.lightCount} numbered mask${plural}.`;
        this.makeMarks(dance, show);
        this.makePicks(dance, show);
        this.updateChoices(show);
        if (show.locked) this.alertAnswer('Answer sealed. Wait for the bell.', false);
        else if (show.chosen.size === dance.act.lightCount) this.alertAnswer('Ready to confirm.');
        else {
          const left = dance.act.lightCount - show.chosen.size;
          const seconds = Math.ceil((scene.duration - scene.elapsed) / 1000);
          this.announce(`Choose from masks 1 through ${dance.act.count}. Choose ${left}${show.chosen.size ? ' more' : ''}. ${seconds} ${seconds === 1 ? 'second' : 'seconds'}.`);
        }
        break;
      case 'reveal': {
        const result = show.results[scene.act];
        byId('outcome').replaceChildren('Reveal · ', part('b', String(result.hits)), ' of ', part('b', String(result.correct.length)), ' found');
        byId('next-dance').querySelector('span')!.textContent = scene.act === 5 ? 'Playbill' : 'Next dance';
        this.makeMarks(dance, show, true);
        this.makePicks(dance, show, true);
        phase.textContent = result.perfect ? 'Bravo!' : result.hits ? 'One found' : 'The lantern path';
        description.textContent = `You found ${result.hits} of ${result.correct.length}. +${result.hits * 100} points.${result.bonus ? ` Speed +${result.bonus}.` : ''}`;
        feedback.textContent = result.chosen.length ? '' : 'Time ran out before a mask was chosen.';
        this.announce(`The lantern${plural} finished at mask${plural} ${result.correct.join(' and ')}. ${description.textContent}`);
        break;
      }
      default: break;
    }
    byId('points').textContent = show.summary().total.toLocaleString('en');
    this.fitMarkPositions();
  }

  updateMode(show: Show) {
    this.mode = show.mode;
    byId('play-mode').textContent = modeLabel[show.mode];
  }

  tick(scene: Scene) {
    const name = scene.phase === 'curtain' ? 'Opening' : scene.phase;
    const phase = byId('length-state');
    if (phase.textContent !== name) phase.textContent = name;
    const value = (Math.max(0, Math.ceil((scene.duration - scene.elapsed) / 100)) / 10).toFixed(1);
    const timer = byId('timer');
    if (timer.textContent !== value) {
      timer.textContent = value;
      if (scene.phase === 'reveal') byId('next-dance').querySelector('[role=timer]')!.textContent = value + ' s';
    }
    const remaining = Math.max(0, Math.min(1, 1 - scene.elapsed / scene.duration));
    timer.style.setProperty('--ring', String(remaining));
    byId('arc').style.strokeDashoffset = String(1 - remaining);
    let waiting = true;
    for (const piece of this.ticks) {
      if (piece.dataset.phase === scene.phase) {
        piece.classList.remove('done');
        piece.style.setProperty('--fill', `${scene.elapsed * 100 / scene.duration}%`);
        waiting = false;
      } else {
        piece.classList.toggle('done', waiting && !['curtain', 'expired'].includes(scene.phase));
        piece.style.removeProperty('--fill');
      }
    }
  }

  rankDay(show: Show) {
    byId('result-day').textContent = show.canRank && show.day !== localDay()
      ? 'Place on ' + show.day : 'Daily place';
  }

  playbill(show: Show, config: BoothConfig, aliasName: string) {
    byId('game').dataset.screen = 'results';
    byId('play-footer').hidden = true;
    byId('timeline').replaceChildren();
    const result = show.summary();
    byId('live-panel').hidden = true;
    byId('results-panel').hidden = false;
    byId('stage-kicker').textContent = 'Final curtain';
    byId('act-name').textContent = 'The Lantern Theatre';
    byId('stage-call').textContent = 'Final bow';
    byId('stage-call').hidden = false;
    this.clearMarks();
    this.clearPicks();
    this.clearTicker();
    const points = byId('result-points');
    points.textContent = result.total.toLocaleString('en');
    const unit = document.createElement('small');
    unit.textContent = 'points';
    points.append(unit);
    // No-break spaces: on a narrow phone the line breaks between the two facts, never between a number and its unit.
    byId('result-speed').textContent = `Speed bonus +${result.bonus}`.replaceAll(' ', '\u00a0') + ' · '
      + `Answer time ${(result.answerMs / 1000).toFixed(1)} s`.replaceAll(' ', '\u00a0');
    byId('result-hits').textContent = `${result.hits} / ${result.available}`;
    byId('result-perfect').textContent = `${result.perfect} / ${show.results.length}`;
    byId('result-rank').textContent = '—';
    byId('result-tip').textContent = replayTip(show.results);
    this.rankDay(show);
    byId('result-note').textContent = show.mode === 'ranked' && show.canRank ? aliasName : show.resultNote;
    byId('tallies').replaceChildren(...show.results.map((dance, index) => {
      const item = document.createElement('li');
      item.classList.toggle('perfect', dance.perfect);
      item.textContent = `${dance.hits}/${dance.correct.length}`;
      item.setAttribute('aria-label', `Dance ${index + 1}, ${dance.hits} of ${dance.correct.length}`);
      return item;
    }));
    this.updatePlaybill(show, config, aliasName);
    this.closeInitials();
    byId('result-title').focus({ preventScroll: true });
    this.announce(`Final playbill. ${result.total} points. ${result.perfect} perfect ${result.perfect === 1 ? 'dance' : 'dances'}.`);
  }

  ranking(place?: Place) {
    byId('result-note').textContent = place ? place.alias : 'Score saved locally. Place could not be read.';
    if (place) byId('result-rank').textContent = `#${place.rank}`;
  }

  updatePlaybill(show: Show, config: BoothConfig, aliasName: string) {
    const wrap = byId('playbill-qr-wrap');
    const canvas = byId<HTMLCanvasElement>('playbill-qr');
    if (show.mode === 'practice') {
      wrap.hidden = true;
      return;
    }
    const summary = show.summary();
    const card = {
      day: show.day,
      alias: aliasName,
      points: summary.total,
      bonus: summary.bonus,
      hits: summary.hits,
      perfect: summary.perfect,
      answerMs: summary.answerMs,
      found: show.results.map(result => result.hits),
    };
    const link = playbillLink(config, location.origin, card);
    const matrix = qrMatrix(link);
    const side = matrix.length + QR_QUIET * 2;
    const moduleSize = 4;
    canvas.width = side * moduleSize;
    canvas.height = side * moduleSize;
    canvas.style.width = `${side * moduleSize}px`;
    canvas.style.height = `${side * moduleSize}px`;
    canvas.dataset.link = link;
    canvas.dataset.matrix = matrix.map(row => row.map(dark => dark ? '1' : '0').join('')).join('\n');
    const context = canvas.getContext('2d', { alpha: false });
    if (context) {
      context.imageSmoothingEnabled = false;
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.fillStyle = '#000';
      matrix.forEach((row, y) => row.forEach((dark, x) => {
        if (dark) context.fillRect((x + QR_QUIET) * moduleSize, (y + QR_QUIET) * moduleSize, moduleSize, moduleSize);
      }));
    }
    wrap.hidden = false;
  }

  showInitials(onSave: (initials: string) => void) {
    this.saveInitials = onSave;
    const input = byId<HTMLInputElement>('initials-input');
    input.value = '';
    byId<HTMLButtonElement>('initials-save').disabled = true;
    byId('initials-countdown').textContent = String(INITIALS_MS / 1000);
    byId('initials').hidden = false;
  }

  initialsCountdown(remainingMs: number) {
    byId('initials-countdown').textContent = String(Math.ceil(remainingMs / 1000));
  }

  closeInitials() {
    byId('initials').hidden = true;
    byId<HTMLInputElement>('initials-input').value = '';
    byId<HTMLButtonElement>('initials-save').disabled = true;
    this.saveInitials = undefined;
  }

  updateChoices(show: Show) {
    const dance = show.performance.dances[show.scene.act];
    for (const [number, button] of this.buttons) {
      button.setAttribute('aria-pressed', String(show.chosen.has(number)));
      button.disabled = show.locked;
      this.marks.querySelector<HTMLElement>(`[data-body="${number}"]`)!.hidden = show.locked;
      byId('spotlights').children[number - 1].classList.toggle('lit', show.chosen.has(number));
    }
    for (const [number, button] of this.pickButtons) {
      const selected = show.chosen.has(number);
      button.setAttribute('aria-pressed', String(selected));
      button.disabled = show.locked;
      const status = button.querySelector('.pick-status');
      if (status) status.textContent = selected ? '✓' : '';
    }
    this.confirm.disabled = show.chosen.size !== dance.act.lightCount || show.locked;
    const count = byId('selection-count');
    if (show.locked) count.textContent = 'Answer sealed';
    else count.replaceChildren('Choose ', part('b', String(dance.act.lightCount)), ' · ', part('b', String(show.chosen.size)), ' chosen');
  }

  focusChoice(direction: number): boolean {
    if (!this.buttons.size) return false;
    const keys = [...this.buttons.keys()];
    const focused = keys.findIndex(number => this.buttons.get(number) === document.activeElement);
    const index = focused < 0 ? (direction > 0 ? 0 : keys.length - 1) : (focused + direction + keys.length) % keys.length;
    this.buttons.get(keys[index])?.focus({ preventScroll: true });
    return true;
  }

  currentChoice() {
    return [...this.buttons].find(([, button]) => button === document.activeElement)?.[0];
  }

  alertAnswer(message: string, display = true) {
    byId('feedback').textContent = display ? message : '';
    this.announce(message);
  }

  announce(message: string) { this.announcer.textContent = message; }

  modal(title: string, template?: HTMLTemplateElement) {
    byId('dialog-title').textContent = title;
    byId('dialog-body').replaceChildren(...(template ? [template.content.cloneNode(true)] : []));
    if (!this.dialog.open) this.dialog.showModal();
    else byId('dialog-close').focus();
    return byId('dialog-body');
  }

  private bearers: number[] = [];

  private clearMarks() {
    this.bearers = [];
    byId('bearers').textContent = '';
    this.buttons.clear();
    this.marks.hidden = true;
    this.marks.replaceChildren();
    byId('spotlights').replaceChildren();
  }

  private clearPicks() {
    this.pickButtons.clear();
    this.pickBar.hidden = true;
    this.pickBar.replaceChildren();
  }

  private clearTicker() {
    this.danceTicker.hidden = true;
    this.danceTicker.replaceChildren();
  }

  private updateTicker(show: Show) {
    const rows = show.results.map((result, index) => {
      const row = document.createElement('li');
      row.append(part('small', 'Dance 0' + (index + 1)), ' ', part('b', result.hits + ' / ' + result.correct.length + ' found'),
        ' +' + result.hits * 100 + ' ', part('span', '+' + result.bonus + ' speed'));
      return row;
    }).slice(-2).reverse();
    this.danceTicker.replaceChildren(...rows);
    this.danceTicker.hidden = rows.length === 0 || !['cue', 'track', 'answer', 'reveal'].includes(show.scene.phase);
  }

  private makeMarks(dance: Dance, show: Show, reveal = false) {
    const labels = maskLabels(dance);
    if (reveal) this.bearers = dance.targets.map(slot=>dance.floorNumbers[dance.destinations[slot]]);
    for (const [index,point] of stops(dance.act.count).entries()) {
      const number = index+1;
      const button = document.createElement('button');
      button.className = 'mark';
      button.type = 'button';
      if (!reveal) button.dataset.choose = String(number);
      button.dataset.fresh = '';
      button.style.left = `${point.x * 100 / WIDTH}%`;
      button.style.top = `${point.y * 100 / HEIGHT}%`;
      button.setAttribute('aria-label', labels[number - 1]);
      button.setAttribute('aria-keyshortcuts', String(number));
      button.setAttribute('aria-pressed', String(show.chosen.has(number)));
      button.disabled = reveal || show.locked;
      const label = document.createElement('span');
      label.textContent = String(number);
      label.setAttribute('aria-hidden', 'true');
      button.append(label);
      this.buttons.set(number, button);
      this.marks.append(button);
      if (!reveal) {
        // A guest at a touch screen presses the dancer, not the sign. That press counts for the number.
        const body = document.createElement('div');
        body.className = 'body-press';
        body.dataset.body = String(number);
        body.dataset.fresh = '';
        body.setAttribute('aria-hidden', 'true');
        this.marks.prepend(body);
      }
      const beam = document.createElement('i');
      beam.style.left = button.style.left;
      beam.style.top = button.style.top;
      beam.classList.toggle('lit', show.chosen.has(number));
      byId('spotlights').append(beam);
      if (reveal) {
        const result = show.results[show.scene.act];
        const chosen = result.chosen.includes(number);
        const bearer = result.correct.includes(number);
        const state = bearer ? chosen ? 'found' : 'missed' : chosen ? 'wrong' : '';
        if (state) {
          const chip = document.createElement('span');
          chip.className = `reveal-chip ${state}`;
          chip.dataset.number = String(number);
          chip.setAttribute('aria-hidden', 'true');
          chip.textContent = state === 'found' ? 'Found +100' : state === 'missed' ? 'Missed bearer' : 'Wrong pick';
          beam.classList.toggle('lit', state === 'found');
          button.classList.add(state);
          if (state !== 'missed') {
            const badge = part('i', state === 'found' ? '✓' : '×');
            badge.className = 'badge';
            button.append(badge);
          }
          this.marks.append(chip);
        }
      }
    }
    this.marks.hidden = false;
  }

  private fitMarkPositions() {
    if (!this.buttons.size) return;
    const field = this.marks.getBoundingClientRect();
    const stage = byId('stage').getBoundingClientRect();
    if (!field.width || !field.height) return;
    const controls = [...document.querySelectorAll<HTMLElement>(
      '.mast-logo, #play-mode, #pause, #timeline, #act-name, #scores, #dance-ticker, #play-footer, #pick-bar, #confirm, #next-dance, #selection-count, #outcome, #bearers'
    )].map(node => node.getBoundingClientRect()).filter(r => r.width && r.height);
    const buttons = [...this.buttons.values()];
    const count = buttons.length;
    const bodies = stops(count).map((point,i) => {
      const size = standingSize(point,field.width,count);
      const beam = byId('spotlights').children[i] as HTMLElement;
      beam.style.setProperty('--height', size.height*field.height/600+'px');
      beam.style.setProperty('--width', size.width*field.width/1000+'px');
      beam.style.setProperty('--feet', size.feet*field.height/600+'px');
      beam.style.setProperty('--pool', (count===6 ? 163 : 240)*field.width/1530+'px');
      const body = standingBounds(point,field,count);
      const press = this.marks.querySelector<HTMLElement>(`[data-body="${i + 1}"]`);
      if (press) Object.assign(press.style, { left: body.left - field.left + 'px', top: body.top - field.top + 'px', width: body.right - body.left + 'px', height: body.bottom - body.top + 'px' });
      return body;
    });
    const limits = {left: stage.left + 16, right: stage.right - 16, top: stage.top + 16, bottom: stage.bottom - 16};
    const scale = Math.min(stage.width / 1920, stage.height / 1080);
    const w = Math.max(44.125, 92 * scale), h = Math.max(44.125, 102 * scale);
    const gap = Math.max(4, Math.round(9 * scale));
    const header = byId('timeline').getBoundingClientRect().bottom;
    const crown = Math.min(...bodies.map(body=>body.top));
    const lane = {...limits,top:Math.max(header+12.25,crown-h-18)};
    const row = tagRow(count,lane,w,h);
    const compact = field.width < 530;
    const tags = compact ? row : placeTags(bodies, controls, limits, w, h, gap) ?? row;
    const chips = [...this.marks.querySelectorAll<HTMLElement>('.reveal-chip')].map(chip => ({
      chip, index: Number(chip.dataset.number) - 1, rect: chip.getBoundingClientRect(),
    }));
    const footprints = tags.map((r,i) => {
      const button = buttons[i];
      const selected = button.getAttribute('aria-pressed')==='true' && !button.classList.contains('wrong');
      const width = Math.max(44.125,(selected?92:76)*scale);
      const height = Math.max(44.125,(selected?102:84)*scale);
      const x = (r.left+r.right)/2;
      return {left:x-width/2,right:x+width/2,top:r.bottom-height,bottom:r.bottom};
    });
    const occupied = [...controls, ...bodies, ...footprints];
    for (const {x,y,size} of lampPositions(count,this.bearers,field.width)) {
      const px = field.left + x*field.width/1000, py = field.top + y*field.height/600;
      const radius = size*field.width/1000;
      occupied.push({left:px-.34*radius,right:px+.34*radius,top:py-radius/2,bottom:py+radius/2});
    }
    for (const {index} of chips) {
      const tag = footprints[index];
      if (tag && buttons[index].querySelector('.badge')) {
        occupied.push({left: tag.right - 23 * scale, right: tag.right + 26 * scale,
          top: tag.top - (buttons[index].classList.contains('wrong') ? 0 : 5 * scale), bottom: tag.top + 56 * scale});
      }
    }
    buttons.forEach((button, i) => {
      const tag = tags[i];
      const body = bodies[i];
      const dx = (tag.left + tag.right - body.left - body.right) / 2;
      const dy = tag.bottom - (body.top + body.bottom) / 2;
      button.style.setProperty('--dx', dx + 'px');
      button.style.setProperty('--dy', dy + 'px');
      const anchor = tag.bottom >= body.top ? (tag.top + tag.bottom) / 2 : tag.bottom;
      // End a side leader at the near edge. A line to the crown from
      // below would cross the face on short screens.
      const endY = anchor < body.top ? body.top - 1 : Math.min(anchor, body.bottom + 1);
      const endX = anchor < body.top ? dx : Math.sign(dx) * Math.max(0, Math.abs(dx) - (body.right - body.left) / 2 - 1);
      const distance = Math.hypot(endX, endY - anchor);
      let leader = button.querySelector('u');
      if (!leader) button.append(leader = document.createElement('u'));
      leader.hidden = distance <= gap + 1;
      leader.style.height = distance + 'px';
      leader.style.top = 'calc(100% - ' + (tag.bottom - anchor) + 'px)';
      leader.style.transform = 'translateX(-50%) rotate(' + Math.atan2(endX, endY - anchor) + 'rad)';
    });
    for (const {chip, index, rect} of chips) {
      const tag = footprints[index];
      const box = tag && rect.width && placeVerdict(tag, limits, rect.width, rect.height, occupied);
      chip.style.visibility = box ? 'visible' : 'hidden';
      if (!box) continue;
      occupied.push(box);
      chip.style.left = (box.left + box.right) / 2 - field.left + 'px';
      chip.style.top = box.top - field.top + 'px';
    }
  }

  private makePicks(dance: Dance, show: Show, reveal = false) {
    const result = reveal ? show.results[show.scene.act] : undefined;
    for (let number = 1; number <= dance.act.count; number++) {
      const button = document.createElement('button');
      button.className = 'pick';
      button.type = 'button';
      button.dataset.pick = String(number);
      button.dataset.fresh = '';
      button.setAttribute('aria-label', `Pick mask ${number}`);
      button.setAttribute('aria-pressed', String(show.chosen.has(number)));
      button.disabled = reveal || show.locked;

      const portrait = document.createElement('span');
      portrait.className = 'pick-avatar';
      portrait.setAttribute('aria-hidden', 'true');
      const label = document.createElement('span');
      label.className = 'pick-number';
      label.textContent = String(number);
      const status = document.createElement('span');
      status.className = 'pick-status';
      status.setAttribute('aria-hidden', 'true');
      status.textContent = show.chosen.has(number) ? '✓' : '';
      button.append(portrait, label, status);

      if (result) {
        const chosen = result.chosen.includes(number);
        const bearer = result.correct.includes(number);
        if (bearer && chosen) {
          button.classList.add('found');
          status.textContent = '✓';
        } else if (bearer) {
          button.classList.add('missed');
          status.textContent = 'BEARER';
          button.setAttribute('aria-label', `Mask ${number}, missed bearer`);
          byId('bearers').append(part('span', number + ' BEARER'));
        } else if (chosen) {
          button.classList.add('wrong');
          status.textContent = '×';
        }
      }
      this.pickButtons.set(number, button);
      this.pickBar.append(button);
    }
    this.pickBar.hidden = false;
  }
}
