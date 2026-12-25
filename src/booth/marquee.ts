import { BoothChannel } from './channel.ts';
import { applyBooth, loadBoothConfig, setBoothBest } from './config.ts';
import { BoothStore, localDay } from './store.ts';
import { byId, showLeaders } from '../screens.ts';

export async function openMarquee() {
  byId('play').hidden = true;
  byId('marquee').hidden = false;
  document.title = "Today's marquee · Mask Parade";
  const cue = byId('marquee-cue');
  const empty = byId('marquee-empty');
  const dateLabel = byId('marquee-day');
  let store: BoothStore | undefined;
  let refreshing = false;
  let naps = 0;
  let until = 0;
  let cachedCue = '';
  let poller = 0;
  let stageTimer = 0;
  const refresh = async () => {
    if (refreshing) return;
    refreshing = true;
    const asked = naps;
    const now = new Date();
    const config = await loadBoothConfig();
    applyBooth(config);
    dateLabel.textContent = new Intl.DateTimeFormat('en', { dateStyle: 'full' }).format(now);
    try {
      store ??= await BoothStore.open();
      const entries = await store.standings(localDay(now));
      setBoothBest(config, entries[0]?.points);
      showLeaders(byId('full-leaders'), entries, 10);
      byId('marquee-total').textContent = `${entries.length} finished ${entries.length === 1 ? 'show' : 'shows'}`;
      empty.textContent = entries.length ? '' : 'The board is waiting for its first playbill.';
    } catch {
      // A read that the sleep stopped says nothing about the store. The page reads again when it wakes.
      if (asked !== naps) return;
      setBoothBest(config);
      store?.close();
      store = undefined;
      showLeaders(byId('full-leaders'), [], 10);
      byId('marquee-total').textContent = 'Board unavailable';
      empty.textContent = 'Local scores are unavailable. The stage can keep playing.';
    } finally {
      refreshing = false;
    }
  };
  const tick = () => {
    const remaining = Math.ceil((until - Date.now()) / 1000);
    const message = remaining > 0 ? `Curtain in ${remaining}` : '';
    if (message !== cachedCue) {
      cachedCue = message;
      cue.hidden = !message;
      cue.textContent = message;
    }
  };
  let channel: BoothChannel | undefined;
  const connect = () => new BoothChannel(signal => {
    if (signal.type === 'sealed') void refresh();
    if (signal.type === 'curtain') {
      until = signal.until;
      tick();
    }
  });
  const loop = () => {
    store?.wake();
    channel ??= connect();
    clearInterval(poller);
    clearInterval(stageTimer);
    poller = window.setInterval(refresh, 850);
    stageTimer = window.setInterval(tick, 100);
    void refresh();
  };
  window.addEventListener('focus', refresh);
  window.addEventListener('pagehide', event => {
    if (event.persisted) {
      naps++;
      store?.sleep();
    }
    channel?.close();
    channel = undefined;
    clearInterval(poller);
    clearInterval(stageTimer);
  });
  window.addEventListener('pageshow', loop);
  byId('marquee-full').addEventListener('click', () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else if (document.documentElement.requestFullscreen) {
      void document.documentElement.requestFullscreen().catch(() => { empty.textContent = 'This browser blocked full screen.'; });
    }
  });
  document.addEventListener('fullscreenchange', () => {
    byId('marquee-full').textContent = document.fullscreenElement ? 'Exit full screen' : 'Full screen';
  });
  loop();
}
