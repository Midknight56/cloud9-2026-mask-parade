import { BoothChannel } from './booth/channel.ts';
import { canTakeInitials, INITIALS_MS, tryPin, type PinState } from './booth/booth.ts';
import { applyBooth, FALLBACK_BOOTH_CONFIG, loadBoothConfig, setBoothBest } from './booth/config.ts';
import { openMarquee } from './booth/marquee.ts';
import { alias, boardKey, BoothStore, isValidInitials, localDay, OPERATOR_SESSION, ticketKey, type Entry, type Place } from './booth/store.ts';
import { StageArt, stageFrame } from './dance/art.ts';
import { makePerformance, PREVIEW } from './dance/paths.ts';
import { Inputs } from './play/input.ts';
import { INTERRUPT_MS, MAX_GAP, READY_MS, Show, STALL_MS, type Mode } from './play/phases.ts';
import { scoreDance } from './play/score.ts';
import { decorateTitles } from './dance/visor.ts';
import { loadPlates } from './dance/plates.ts';
import { TheatreSound } from './play/sound.ts';
import { byId, onEnter, Screens, showLeaders, versionTags } from './screens.ts';

type Seat = 'owned' | 'spectator' | 'storage';
type Preferences = { sound: boolean; music: boolean; quiet: boolean; contrast: boolean };

const PREF_KEY = 'mask-parade-settings';
const MOTIF_KEY = 'mask-parade-motifs';
const SEAT_KEY = 'mask-parade-seat';

// Safari on an iPhone zooms in when a finger opens a box with small letters, and the page stays zoomed. This stops it there. Two fingers still zoom.
if (/iPhone.+Version\//.test(navigator.userAgent)) document.querySelector<HTMLMetaElement>('meta[name="viewport"]')!.content += ', maximum-scale=1';
let pinState: PinState = { misses: 0, lockedUntil: 0 };

function token(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), value => value.toString(16).padStart(2, '0')).join('');
}

// A reload is the same tab, so the page takes its own seat name back. Without it, the old claim locks the player out.
// The name leaves the tab's store as soon as the page runs, so a copied tab never gets it.
function takeSeatName(): string | null {
  try {
    const kept = sessionStorage.getItem(SEAT_KEY);
    sessionStorage.removeItem(SEAT_KEY);
    return kept;
  } catch { return null; }
}

function readPreferences(): Preferences {
  try {
    const saved = JSON.parse(localStorage.getItem(PREF_KEY) ?? '{}');
    return {
      sound: typeof saved.sound === 'boolean' ? saved.sound : true,
      music: typeof saved.music === 'boolean' ? saved.music : true,
      quiet: typeof saved.quiet === 'boolean' ? saved.quiet : matchMedia('(prefers-reduced-motion: reduce)').matches,
      contrast: typeof saved.contrast === 'boolean' ? saved.contrast : matchMedia('(prefers-contrast: more)').matches,
    };
  } catch {
    return { sound: true, music: true, quiet: matchMedia('(prefers-reduced-motion: reduce)').matches, contrast: matchMedia('(prefers-contrast: more)').matches };
  }
}

function button(label: string, main = true): HTMLButtonElement {
  const option = document.createElement('button');
  option.type = 'button';
  option.className = `button ${main ? 'gold' : 'outline'}`;
  option.textContent = label;
  return option;
}

function paragraph(copy: string): HTMLElement {
  const p = document.createElement('p');
  p.textContent = copy;
  return p;
}

class Theatre {
  private readonly screens = new Screens();
  private readonly sound = new TheatreSound();
  private readonly preferences = readPreferences();
  private readonly owner = takeSeatName() ?? token();
  private readonly input: Inputs;
  private readonly channel: BoothChannel;
  private readonly art: StageArt;
  private store?: BoothStore;
  private seat: Seat = 'storage';
  private show?: Show;
  private controller?: number;
  private ready = false;
  private acquiring = false;
  private startedAt = 0;
  private rafAt = 0;
  private previewAt = 0;
  private sequence = 0;
  private day = localDay();
  private purgedDay?: string;
  private purging = false;
  private dialogKind = '';
  private audioOk = true;
  private hiddenAt = 0;
  private idleKey = 0;
  private boothConfig = FALLBACK_BOOTH_CONFIG;
  private boothSequence = 0;
  private bestScore?: number | null;
  private currentPlaybillAlias = '';
  private initialsTimer?: number;
  private initialsUntil = 0;
  private initialsShow?: Show;
  private pinApproved = false;
  private naps = 0;

  constructor(art: StageArt) {
    this.art = art;
    this.input = new Inputs(() => this.sync(), (action, controller) => this.handle(action, controller),
      () => this.interrupt('The controller was disconnected.'));
    this.channel = new BoothChannel(signal => {
      if (signal.type === 'sealed') void this.readStandings();
    });
    this.applyPreferences();
    this.bindButtons();
    this.screens.idle('owned', false);
    this.preview(performance.now());
    window.addEventListener('blur', () => this.interrupt('The play window lost focus.'));
    window.addEventListener('focus', () => {
      this.sync();
      if (!this.show) void this.claim();
      else void this.readStandings();
    });
    window.addEventListener('pagehide', event => {
      this.clearInitials();
      this.interrupt('The play window was hidden.');
      try { sessionStorage.setItem(SEAT_KEY, this.owner); } catch { /* a new name waits until the old claim ends */ }
      // A page that sleeps keeps its seat for the few seconds of the claim.
      if (event.persisted) {
        this.naps++;
        this.store?.sleep();
      } else void this.store?.relinquish(this.owner).catch(() => undefined);
    });
    window.addEventListener('pageshow', event => {
      this.store?.wake();
      if (event.persisted) void this.readStandings();
      takeSeatName();
      if (this.ready && !this.show) void this.claim();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.clearInitials();
        this.interrupt('The play window was hidden.');
      }
      else this.sync();
    });
    window.setInterval(() => { void this.heartbeat(); }, 1250);
    requestAnimationFrame(this.frame);
    void this.init();
  }

  private async init() {
    void this.refreshBooth();
    // A show keeps one cast from the first dance to the last. So the pictures come first, then the start button.
    try {
      this.store = await BoothStore.open();
      await this.purgeIfDue();
      await this.art.settled;
      this.seat = await this.store.claim(this.owner) ? 'owned' : 'spectator';
    } catch {
      this.seat = 'storage';
      await this.art.settled;
    }
    this.ready = true;
    this.screens.idle(this.seat, this.ready);
    await this.readStandings();
  }

  private idle(focus = false) {
    this.clearInitials();
    this.show = undefined;
    this.currentPlaybillAlias = '';
    this.art.enterLobby();
    this.input.setScene();
    this.input.setController(undefined);
    this.controller = undefined;
    this.idleKey++;
    this.previewAt = performance.now();
    this.sound.stop();
    if (this.dialogKind === 'pause') this.screens.dialog.close();
    this.screens.idle(this.seat, this.ready);
    if (!document.hidden) this.preview(this.previewAt);
    if (focus && this.seat !== 'spectator') byId('start').focus({ preventScroll: true });
    void this.readStandings();
  }

  private async purgeIfDue() {
    const today = localDay();
    if (!this.store || this.purging || this.purgedDay === today) return;
    this.purging = true;
    try {
      await this.store.purge(today);
      this.purgedDay = today;
    } finally {
      this.purging = false;
    }
  }

  private async heartbeat() {
    if (!this.ready) return;
    const today = localDay();
    if (today !== this.day) {
      this.day = today;
      if (this.show?.scene.phase === 'results') this.screens.rankDay(this.show);
      try { localStorage.removeItem(MOTIF_KEY); } catch { /* disabled */ }
      await this.readStandings();
    }
    // The tab in front asks for the seat again and again. So it takes the seat by itself when the other tab is closed.
    if (this.seat === 'owned' || (!this.show && document.hasFocus())) await this.claim();
    if (this.seat !== 'owned' && !this.show) await this.readStandings();
    // A recovered seat may have missed startup or midnight cleanup.
    try { await this.purgeIfDue(); } catch { /* Retry on the next heartbeat. */ }
  }

  private async claim() {
    if (!this.ready || this.acquiring) return;
    this.acquiring = true;
    const previous = this.seat;
    const naps = this.naps;
    try {
      this.store ??= await BoothStore.open();
      this.seat = await this.store.claim(this.owner) ? 'owned' : 'spectator';
    } catch {
      // A claim that the sleep stopped says nothing about the store.
      if (naps === this.naps) {
        this.store?.close();
        this.store = undefined;
        this.seat = 'storage';
      }
    } finally {
      this.acquiring = false;
    }
    this.updateClearAvailability();
    if (this.seat === 'spectator' && this.show && this.show.scene.phase !== 'results') {
      this.idle();
      this.screens.announce('The play seat moved to another tab. This performance was abandoned.');
    } else if (this.seat === 'storage' && this.show?.mode === 'ranked') {
      this.show.loseStorage();
      this.screens.updateMode(this.show);
    } else if (previous !== this.seat && !this.show) {
      this.screens.idle(this.seat, this.ready);
    }
    if (previous !== this.seat) await this.readStandings();
  }

  private async readStandings() {
    const current = ++this.sequence;
    const status = byId('board-status');
    if (!this.store) {
      this.bestScore = undefined;
      setBoothBest(this.boothConfig);
      showLeaders(byId('home-leaders'), [], 3);
      status.textContent = 'The daily board is unavailable.';
      return;
    }
    try {
      const places = await this.store.standings();
      if (current !== this.sequence) return;
      this.bestScore = places[0]?.points ?? null;
      setBoothBest(this.boothConfig, this.bestScore);
      showLeaders(byId('home-leaders'), places, 3);
      status.textContent = places.length ? `${places.length} finished ${places.length === 1 ? 'show' : 'shows'} today` : 'Waiting for the first playbill.';
    } catch {
      if (current !== this.sequence) return;
      this.bestScore = undefined;
      setBoothBest(this.boothConfig);
      showLeaders(byId('home-leaders'), [], 3);
      status.textContent = 'The daily board is unavailable.';
    }
  }

  private start(mode: Mode, controller?: number) {
    if (!this.ready || this.seat === 'spectator' || document.hidden || !document.hasFocus() || this.screens.dialog.open ||
      (this.show && this.show.scene.phase !== 'results')) return false;
    this.clearInitials();
    this.sound.stop();
    const day = localDay();
    let previous = '';
    try {
      const saved = localStorage.getItem(MOTIF_KEY)?.split('/');
      if (saved?.[0] === day) previous = saved[1];
    } catch { /* optional */ }
    const performancePlan = makePerformance(previous);
    try { localStorage.setItem(MOTIF_KEY, `${day}/${performancePlan.motifs}`); } catch { /* optional */ }
    if (mode === 'ranked' && this.seat === 'storage') mode = 'temporary';
    const now = performance.now();
    const running = new Show(performancePlan, mode, now, token(), day);
    this.currentPlaybillAlias = alias(running.runId);
    this.art.freezeForTurn();
    this.show = running;
    this.rafAt = now;
    this.startedAt = now;
    this.controller = controller;
    this.input.setController(controller);
    this.input.setScene(running.scene);
    this.screens.start(running);
    this.screens.tick(running.scene);
    this.art.draw(stageFrame(performancePlan.dances[0], 'curtain', 0), 0);
    window.scrollTo(0, 0);
    void this.sound.unlock().then(ok => {
      this.audioOk = ok;
      if (this.show === running && running.scene.phase === 'curtain' && running.interruptionAt === null) this.sound.phase('curtain');
    });
    this.channel.send({ type: 'curtain', until: Date.now() + READY_MS });
    void this.refreshBooth(running);
    return true;
  }

  private async refreshBooth(expectedShow?: Show) {
    const request = ++this.boothSequence;
    const config = await loadBoothConfig();
    if (request !== this.boothSequence || (expectedShow && this.show !== expectedShow)) return;
    this.boothConfig = config;
    applyBooth(config);
    setBoothBest(config, this.bestScore);
    if (this.show?.scene.phase === 'results' && this.currentPlaybillAlias) {
      this.screens.updatePlaybill(this.show, config, this.currentPlaybillAlias);
    }
  }

  private updateClearAvailability() {
    const clear = document.getElementById('clear-board') as HTMLButtonElement | null;
    if (clear) clear.disabled = !this.store || this.seat !== 'owned';
  }

  private clearInitials() {
    if (this.initialsTimer !== undefined) clearInterval(this.initialsTimer);
    this.initialsTimer = undefined;
    this.initialsUntil = 0;
    this.initialsShow = undefined;
    this.screens.closeInitials();
  }

  private offerInitials(show: Show, place: Place) {
    this.clearInitials();
    if (show.mode !== 'ranked' || !canTakeInitials(place.rank)) return;
    this.initialsShow = show;
    this.initialsUntil = Date.now() + INITIALS_MS;
    this.screens.showInitials(initials => { void this.saveInitials(show, place, initials); });
    const update = () => {
      if (this.initialsShow !== show || this.show !== show || show.scene.phase !== 'results' || document.hidden || Date.now() >= this.initialsUntil) {
        this.clearInitials();
        return;
      }
      this.screens.initialsCountdown(this.initialsUntil - Date.now());
    };
    update();
    this.initialsTimer = window.setInterval(update, 100);
  }

  private async saveInitials(show: Show, place: Place, initials: string) {
    if (this.initialsShow !== show || this.show !== show || document.hidden || Date.now() >= this.initialsUntil || !isValidInitials(initials)) return;
    this.clearInitials();
    try {
      if (!this.store || await this.store.setAlias(place.key, initials) !== 'saved') return;
    } catch { return; }
    this.channel.send({ type: 'sealed' });
    if (this.show === show && show.scene.phase === 'results') {
      this.currentPlaybillAlias = initials;
      this.screens.ranking({ ...place, alias: initials });
      this.screens.updatePlaybill(show, this.boothConfig, initials);
    }
    void this.readStandings();
  }

  private sync(now = performance.now()): string {
    const show = this.show;
    if (!show) return `idle-${this.idleKey}`;
    if (show.interruptionAt !== null) {
      if (show.abandoned(Date.now())) this.idle(!document.hidden);
      else {
        const remaining = Math.ceil((INTERRUPT_MS - Date.now() + show.interruptionAt) / 1000);
        const clock = document.getElementById('pause-time');
        if (clock) clock.textContent = `${remaining} s`;
      }
      return 'pause';
    }
    const gap = now - this.rafAt;
    const terminal = show.scene.phase === 'results' || show.scene.phase === 'expired';
    if (!terminal && (gap > STALL_MS || document.hidden)) {
      this.interrupt(gap > STALL_MS ? 'The performance clock stopped.' : 'The play window was hidden.', Date.now() - Math.max(0, gap));
      if (show.abandoned(Date.now())) this.idle(!document.hidden);
      return 'pause';
    }
    if (!terminal && gap > MAX_GAP) {
      show.hold(now, this.rafAt);
      this.rafAt = now;
    }
    const before = show.scene.key;
    const scene = show.advance(now);
    if (scene.phase === 'expired') {
      this.idle(!document.hidden);
      return `idle-${this.idleKey}`;
    }
    if (before !== scene.key) {
      this.input.setScene(scene);
      this.sound.stop();
      this.sound.phase(scene.phase, show.results[scene.act]?.hits, scene);
      if (scene.phase === 'results') {
        this.clearInitials();
        this.currentPlaybillAlias = alias(show.runId);
        this.screens.playbill(show, this.boothConfig, this.currentPlaybillAlias);
        if (show.canRank) void this.save(show);
      } else {
        this.screens.onPhase(show);
      }
    }
    return `${show.runId}/${scene.key}/${show.locked}`;
  }

  private readonly frame = (now: number) => {
    this.sync(now);
    this.rafAt = now;
    if (!document.hidden) {
      this.input.poll();
      const show = this.show;
      if (show && show.interruptionAt === null) {
        const scene = show.scene;
        this.screens.tick(scene);
        if (scene.phase === 'results') {
          const seconds = String(Math.ceil((scene.duration - scene.elapsed) / 1000));
          if (byId('reset-seconds').textContent !== seconds) byId('reset-seconds').textContent = seconds;
          this.art.draw(stageFrame(PREVIEW, 'curtain', 0), now / 1000);
        } else if (scene.phase !== 'expired') {
          const frame = stageFrame(show.performance.dances[scene.act], scene.phase, scene.elapsed / scene.duration, show.results[scene.act]);
          this.art.draw(frame, (now - this.startedAt) / 1000);
        }
      } else if (!show) {
        this.preview(now);
      }
    }
    requestAnimationFrame(this.frame);
  };

  private preview(now: number) {
    const elapsed = (now - this.previewAt + 10800) % 10800;
    const result = scoreDance(PREVIEW.answer, PREVIEW.answer);
    const phase = elapsed < 2100 ? 'cue' : elapsed < 5900 ? 'track' : elapsed < 7300 ? 'answer' : elapsed < 9300 ? 'reveal' : 'curtain';
    const time = phase === 'cue' ? elapsed / 2100
      : phase === 'track' ? (elapsed - 2100) / 3800
      : phase === 'answer' ? (elapsed - 5900) / 1400
      : phase === 'reveal' ? (elapsed - 7300) / 2000 : (elapsed - 9300) / 1500;
    const messages = { cue: 'Rehearsal · Find the light', track: 'Rehearsal · Follow the bearer',
      answer: 'Rehearsal · The masks stop', reveal: 'Rehearsal · See the route', curtain: 'Silent rehearsal' };
    const label = byId('preview-state');
    if (label.textContent !== messages[phase]) label.textContent = messages[phase];
    this.art.draw(stageFrame(PREVIEW, phase, time, result), now / 1000, PREVIEW);
  }

  private async save(show: Show) {
    const { total: points, hits, perfect, answerMs, bonus } = show.summary();
    const key = ticketKey(show.day, show.runId);
    const entry: Entry = { key, board: boardKey(show.day), day: show.day, finish: Date.now(), alias: alias(show.runId), points, answerMs, bonus, hits, perfect };
    const showTemporary = () => {
      if (this.show === show) byId('result-note').textContent = 'Temporary result. This playbill could not be saved.';
    };
    const store = this.store;
    if (!store) {
      showTemporary();
      return;
    }
    try {
      const result = await store.seal(this.owner, { entry, seed: show.performance.seed, log: show.log });
      if (result === 'lost-seat') {
        showTemporary();
        return;
      }
    } catch {
      showTemporary();
      return;
    }
    this.channel.send({ type: 'sealed' });
    // A failed rank lookup cannot undo a committed score.
    const places = await store.standings(show.day).catch(() => undefined);
    if (this.show === show) {
      this.bestScore = places ? places[0]?.points ?? null : undefined;
      setBoothBest(this.boothConfig, this.bestScore);
      const place = places?.find(candidate => candidate.key === key);
      this.screens.ranking(place);
      if (place) {
        this.currentPlaybillAlias = place.alias;
        this.screens.updatePlaybill(show, this.boothConfig, place.alias);
        this.offerInitials(show, place);
      }
    }
  }

  private interrupt(reason: string, wallTime = Date.now()) {
    const show = this.show;
    if (!show || show.interruptionAt !== null || show.scene.phase === 'results' || show.scene.phase === 'expired') {
      this.sound.stop();
      return;
    }
    this.hiddenAt = wallTime;
    const practice = show.mode === 'practice';
    show.interrupt(wallTime, reason);
    this.sound.stop();
    this.screens.updateMode(show);
    this.dialogKind = 'pause';
    const body = this.screens.modal('Show paused');
    const resume = button('Resume as practice');
    const restart = button('Return to the lobby', false);
    const wait = paragraph('Returns to the lobby after 10 seconds. ');
    const timer = document.createElement('strong');
    timer.id = 'pause-time';
    timer.textContent = '10 s';
    wait.append(timer);
    body.append(paragraph(reason + (practice ? '' : ' This turn is now unranked.')), wait, resume, restart);
    resume.addEventListener('click', () => this.resume());
    restart.addEventListener('click', () => this.idle(true));
  }

  private resume() {
    const now = performance.now();
    if (!this.show?.resume(now, Date.now())) return;
    this.startedAt += Math.max(0, Date.now() - this.hiddenAt);
    this.rafAt = now;
    this.controller = undefined;
    this.input.setController(undefined);
    this.screens.dialog.close();
    this.screens.onPhase(this.show);
    this.screens.updateChoices(this.show);
    const running = this.show;
    const key = running.scene.key;
    void this.sound.unlock().then(ok => {
      this.audioOk = ok;
      if (ok && this.show === running && running.interruptionAt === null && running.scene.key === key) {
        this.sound.accompany(running.scene);
      }
    });
  }

  private handle(action: 'primary' | 'focus-next' | 'focus-prev' | 'confirm' | 'pause' | { floor: number }, controller?: number): boolean {
    // Keep the UI transition and this input on the same side of the deadline.
    const inputAt = performance.now();
    const phaseToken = this.sync(inputAt);
    if (document.hidden || !document.hasFocus()) return false;
    const show = this.show;
    if (this.screens.dialog.open) {
      if (this.dialogKind === 'pause' && controller !== undefined && action === 'primary') {
        this.resume();
        return true;
      }
      return false;
    }
    if (action === 'pause') {
      if (!show) return controller !== undefined && this.start('ranked', controller);
      if (show.scene.phase === 'results') this.idle(true);
      else this.interrupt('You paused the show.');
      return true;
    }
    if (action === 'primary' && (!show || show.scene.phase === 'results')) {
      return this.start(show?.mode === 'practice' ? 'practice' : 'ranked', controller);
    }
    if (!show || show.scene.phase !== 'answer' || show.locked) return false;
    if (controller !== undefined && this.controller !== controller) {
      this.controller = controller;
      this.input.setController(controller);
    }
    if (action === 'focus-next' || action === 'focus-prev') return this.screens.focusChoice(action === 'focus-next' ? 1 : -1);
    if (action === 'confirm') {
      const locked = show.confirm(show.scene.key, inputAt);
      if (locked === 'locked') {
        this.sound.lock();
        this.screens.updateChoices(show);
        this.screens.alertAnswer('Answer sealed. Wait for the bell.', false);
      }
      return true;
    }
    const floor = action === 'primary' ? this.screens.currentChoice() : action.floor;
    if (floor === undefined) return this.screens.focusChoice(1);
    const stamp = `${show.runId}/${show.scene.key}/${show.locked}`;
    if (stamp !== phaseToken) return false;
    const result = show.toggle(floor, show.scene.key, inputAt);
    if (result === 'over') this.screens.alertAnswer('All lanterns assigned. Remove a mask to change your pick.');
    if (result === 'picked' || result === 'removed') {
      this.sound.select(result === 'removed');
      this.screens.updateChoices(show);
      const count = show.performance.dances[show.scene.act].act.lightCount - show.chosen.size;
      this.screens.alertAnswer(count ? `Choose ${count} more.` : 'Ready to confirm.', !count);
    }
    return result !== 'ignored';
  }

  private bindButtons() {
    const fresh = (name: string, run: () => unknown) => {
      const control = byId<HTMLButtonElement>(name);
      control.addEventListener('click', event => { if (this.input.validClick(event, control)) run(); });
    };
    fresh('start', () => this.start('ranked'));
    fresh('practice', () => this.start('practice'));
    fresh('again', () => this.start(this.show?.mode === 'practice' ? 'practice' : 'ranked'));
    fresh('confirm', () => this.handle('confirm'));
    fresh('claim', () => this.claim());
    const choose = (event: MouseEvent, node: HTMLElement, number: string | undefined) => {
      if (number && this.input.validClick(event, node)) this.handle({ floor: Number(number) });
    };
    this.screens.marks.addEventListener('click', event => {
      const node = event.target instanceof HTMLElement ? event.target.closest<HTMLElement>('[data-choose], [data-body]') : null;
      if (node) choose(event, node, node.dataset.choose ?? node.dataset.body);
    });
    this.screens.pickBar.addEventListener('click', event => {
      const node = event.target instanceof HTMLElement ? event.target.closest<HTMLButtonElement>('.pick') : null;
      if (node) choose(event, node, node.dataset.pick);
    });
    byId('pause').addEventListener('click', () => { this.sync(); this.interrupt('You paused the show.'); });
    byId('help').addEventListener('click', () => this.openDialog('help', 'How to play'));
    byId('credits').addEventListener('click', () => {
      if (!this.show) this.openDialog('credits', 'Credits');
    });
    if (OPERATOR_SESSION) byId('settings').textContent = 'Operator settings';
    byId('settings').addEventListener('click', () => this.settings());
    this.screens.dialog.addEventListener('cancel', event => { if (this.dialogKind === 'pause') event.preventDefault(); });
    this.screens.dialog.addEventListener('close', () => {
      // close is queued. A rapid pause after Resume can reopen this same
      // element before the earlier close event arrives.
      if (this.screens.dialog.open) return;
      if (this.dialogKind === 'pause' && this.show?.interruptionAt !== null && this.show) this.resume();
      this.dialogKind = '';
    });
  }

  private openDialog(kind: 'help' | 'credits' | 'settings', title: string) {
    this.dialogKind = kind;
    const body = this.screens.modal(title, byId<HTMLTemplateElement>(kind + '-copy'));
    versionTags(body);
  }

  private settings() {
    if (this.show) return;
    this.openDialog('settings', OPERATOR_SESSION ? 'Operator settings' : 'Booth settings');
    for (const [id, property] of [['sound', 'sound'], ['music', 'music'], ['decor', 'quiet'], ['contrast', 'contrast']] as const) {
      const box = byId<HTMLInputElement>(`${id}-setting`);
      box.checked = this.preferences[property];
      box.addEventListener('change', () => {
        this.preferences[property] = box.checked;
        this.applyPreferences();
        try { localStorage.setItem(PREF_KEY, JSON.stringify(this.preferences)); } catch { /* current window still has the chosen settings */ }
        if (property === 'sound' && box.checked) void this.sound.unlock().then(ok => {
          this.audioOk = ok;
          if (ok && !this.show && this.screens.dialog.open) this.sound.select();
          this.audioStatus();
        });
        else this.audioStatus();
      });
    }
    this.audioStatus();
    const clear = byId<HTMLButtonElement>('clear-board');
    const pinStep = byId('pin-step');
    if (!OPERATOR_SESSION) {
      clear.remove();
      pinStep.remove();
      return;
    }
    clear.disabled = !this.store || this.seat !== 'owned';
    clear.hidden = true;
    this.pinApproved = false;
    pinStep.hidden = false;
    const pin = byId<HTMLInputElement>('staff-pin');
    const check = byId<HTMLButtonElement>('check-pin');
    const message = byId('pin-message');
    check.addEventListener('click', () => {
      const now = Date.now();
      const result = tryPin(pin.value, this.boothConfig, pinState, now);
      pinState = result.state;
      if (result.ok) {
        this.pinApproved = true;
        pinStep.hidden = true;
        clear.hidden = false;
        this.updateClearAvailability();
        message.textContent = '';
      } else {
        const locked = result.why === 'locked' || result.state.lockedUntil > now;
        message.textContent = result.why === 'no-pin' ? 'Set a staff PIN in booth.json to clear the board.'
          : locked ? 'Too many tries. Wait 45 seconds.' : 'That PIN is not right.';
      }
    });
    pin.addEventListener('keydown', event => onEnter(event, () => check.click()));
    clear.addEventListener('click', () => this.confirmClear());
  }

  private audioStatus() {
    const status = document.getElementById('audio-state');
    const music = document.getElementById('music-setting') as HTMLInputElement | null;
    if (music) music.disabled = !this.preferences.sound;
    if (status) status.textContent = this.preferences.sound ? this.audioOk ? '' : 'Audio could not start. All cues remain visible.' : 'Sound muted.';
  }

  private confirmClear() {
    if (!OPERATOR_SESSION || !this.pinApproved || !this.store || this.seat !== 'owned' || this.show) return;
    const day = localDay();
    this.dialogKind = 'clear';
    const body = this.screens.modal('Clear the daily board?');
    const clear = button('Clear today’s scores');
    const cancel = button('Keep scores', false);
    const info = paragraph('This removes today’s playbills and staff verification logs from this booth.');
    body.append(info, clear, cancel);
    cancel.addEventListener('click', () => this.settings());
    clear.addEventListener('click', async () => {
      if (!this.screens.dialog.open || !clear.isConnected || this.show) return;
      clear.disabled = true;
      try {
        if (!this.store || this.seat !== 'owned') {
          info.textContent = 'The play seat moved. Close this dialog and check the play seat.';
          return;
        }
        if (localDay() !== day) {
          info.textContent = 'The booth day changed. Reopen settings to clear today’s scores.';
          return;
        }
        await this.store.clearDay(day, this.owner);
        this.channel.send({ type: 'sealed' });
        void this.readStandings();
        this.screens.dialog.close();
      } catch {
        info.textContent = 'The board could not be cleared. Check the play seat and try again.';
        clear.disabled = false;
      }
    });
  }

  private applyPreferences() {
    this.art.setQuiet(this.preferences.quiet);
    this.sound.setEnabled(this.preferences.sound, this.preferences.music);
    document.documentElement.classList.toggle('high-contrast', this.preferences.contrast);
    document.documentElement.classList.toggle('reduced-decoration', this.preferences.quiet);
  }
}

// On a wide, tall window the QR code and the initials box move onto the stage so the score panel fits on screen.
function placeResultExtras() {
  const extras = document.getElementById('results-extras');
  const slot = document.getElementById('results-slot');
  const home = document.getElementById('result-tip');
  if (!extras || !slot || !home) return;
  const wide = matchMedia('(min-width: 900px) and (min-height: 600px)');
  const move = () => {
    if (wide.matches) slot.append(extras);
    else home.before(extras);
  };
  wide.addEventListener('change', move);
  move();
}
// Results can introduce a new weight after the booth loses its connection.
// Request every bundled face on both screens while the local server is available.
void Promise.allSettled(Array.from(document.fonts, face => face.load()));
placeResultExtras();
versionTags();
if (new URLSearchParams(location.search).has('marquee')) {
  decorateTitles('soon');
  void loadPlates().then(parts => decorateTitles(parts?.seal));
  void openMarquee();
} else {
  try {
    const art = new StageArt(byId<HTMLCanvasElement>('art'));
    new Theatre(art);
  } catch {
    byId('load-state').textContent = 'Canvas or browser storage controls could not initialize. Try a current browser with JavaScript enabled.';
    byId('art-fallback').hidden = false;
    const retry = button('Try loading the stage again');
    retry.addEventListener('click', () => location.reload());
    byId('load-state').after(retry);
  }
}
