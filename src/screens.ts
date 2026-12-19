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

const modeLabel = { ranked: 'Daily ranked show', practice: 'Unranked practice', temporary: 'Temporary results' };

export class Screens {
  readonly marks = byId('marks');
  readonly announcer = byId('announcer');
  readonly dialog = byId<HTMLDialogElement>('dialog');
  readonly confirm = byId<HTMLButtonElement>('confirm');
  readonly buttons = new Map<number, HTMLButtonElement>();
  private readonly ticks = ['cue', 'track', 'answer', 'reveal'].map(phase => {
    const node = document.createElement('span');
    node.dataset.phase = phase;
    return node;
  });
  private mode: Show['mode'] | null = null;
  private saveInitials?: (initials: string) => void;

  constructor() {
    const input = byId<HTMLInputElement>('initials-input');
    const save = byId<HTMLButtonElement>('initials-save');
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
    save.addEventListener('click', () => {
      if (isValidInitials(input.value)) this.saveInitials?.(input.value);
    });
  }

  idle(seat: 'owned' | 'spectator' | 'storage', available: boolean) {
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
    this.announce('');
    this.mode = null;
  }

  start(show: Show) {
    this.clearResults();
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
    const plural = dance.act.lightCount === 1 ? '' : 's';
    const call = byId('stage-call');
    call.hidden = scene.phase !== 'curtain';
    call.textContent = scene.phase === 'curtain' ? 'Curtain rising' : '';
    this.clearMarks();
    byId('selection-row').hidden = scene.phase !== 'answer';
    byId('stage-kicker').textContent = 'On stage';
    byId('act-name').textContent = dance.act.name;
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
        this.makeMarks(dance);
        this.updateChoices(show);
        if (show.locked) this.alertAnswer('Answer sealed. Wait for the bell.');
        else if (show.chosen.size === dance.act.lightCount) this.alertAnswer('Ready to confirm.');
        else {
          const left = dance.act.lightCount - show.chosen.size;
          const seconds = Math.ceil((scene.duration - scene.elapsed) / 1000);
          this.announce(`Choose from masks 1 through ${dance.act.count}. Choose ${left}${show.chosen.size ? ' more' : ''}. ${seconds} ${seconds === 1 ? 'second' : 'seconds'}.`);
        }
        break;
      case 'reveal': {
        const result = show.results[scene.act];
        phase.textContent = result.perfect ? 'Bravo!' : result.hits ? 'One found' : 'The lantern path';
        description.textContent = `You found ${result.hits} of ${result.correct.length}. +${result.hits * 100} points.${result.bonus ? ` Speed +${result.bonus}.` : ''}`;
        feedback.textContent = result.chosen.length ? '' : 'Time ran out before a mask was chosen.';
        this.announce(`The lantern${plural} finished at mask${plural} ${result.correct.join(' and ')}. ${description.textContent}`);
        break;
      }
      default: break;
    }
    byId('points').textContent = show.summary().total.toLocaleString('en');
  }

  updateMode(show: Show) {
    this.mode = show.mode;
    byId('play-mode').textContent = modeLabel[show.mode];
  }

  tick(scene: Scene) {
    const name = ({ curtain: 'Opening cue', cue: 'Lantern cue', track: 'Tracking', answer: 'Answer window', reveal: 'Reveal', results: 'Playbill', expired: '' })[scene.phase];
    byId('length-state').textContent = name;
    const countdown = Math.max(0, Math.ceil((scene.duration - scene.elapsed) / 1000));
    const timer = byId('timer');
    const value = `${countdown} s`;
    if (timer.textContent !== value) timer.textContent = value;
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
    const result = show.summary();
    byId('live-panel').hidden = true;
    byId('results-panel').hidden = false;
    byId('stage-kicker').textContent = 'Final curtain';
    byId('act-name').textContent = 'The Lantern Theatre';
    byId('stage-call').textContent = 'Final bow';
    byId('stage-call').hidden = false;
    this.clearMarks();
    const points = byId('result-points');
    points.textContent = result.total.toLocaleString('en');
    const unit = document.createElement('small');
    unit.textContent = 'points';
    points.append(unit);
    byId('result-speed').textContent = `Speed bonus +${result.bonus} · Answer time ${(result.answerMs / 1000).toFixed(1)} s`;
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
    this.announce(`Final playbill. ${result.total} points. ${result.perfect} perfect dances.`);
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
    }
    this.confirm.disabled = show.chosen.size !== dance.act.lightCount || show.locked;
    byId('selection-count').textContent = show.locked ? 'Answer sealed' : `${show.chosen.size} of ${dance.act.lightCount} chosen`;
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

  alertAnswer(message: string) {
    byId('feedback').textContent = message;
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

  private clearMarks() {
    this.buttons.clear();
    this.marks.hidden = true;
    this.marks.replaceChildren();
  }

  private makeMarks(dance: Dance) {
    const labels = maskLabels(dance);
    const positions = dance.marks.map((point, i) => ({ point, number: dance.floorNumbers[i] })).sort((a, b) => a.number - b.number);
    for (const { point, number } of positions) {
      const button = document.createElement('button');
      button.className = 'mark';
      button.type = 'button';
      button.dataset.choose = String(number);
      button.dataset.fresh = '';
      button.style.left = `${point.x * 100 / WIDTH}%`;
      button.style.top = `${point.y * 100 / HEIGHT}%`;
      button.setAttribute('aria-label', labels[number - 1]);
      button.setAttribute('aria-keyshortcuts', String(number));
      const label = document.createElement('span');
      label.textContent = String(number);
      label.setAttribute('aria-hidden', 'true');
      button.append(label);
      this.buttons.set(number, button);
      this.marks.append(button);
    }
    this.marks.hidden = false;
  }
}
