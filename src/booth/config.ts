import { parseBoothConfig, type BoothConfig } from './booth.ts';

export const FALLBACK_BOOTH_CONFIG = parseBoothConfig({});

let loaded = FALLBACK_BOOTH_CONFIG;
let requested = 0;
let lastSuccess = 0;

export async function loadBoothConfig(): Promise<BoothConfig> {
  const request = ++requested;
  try {
    const response = await fetch('./booth.json', { cache: 'no-store' });
    if (!response.ok) return loaded;
    const config = parseBoothConfig(await response.json());
    if (request > lastSuccess) {
      loaded = config;
      lastSuccess = request;
    }
    return loaded;
  } catch {
    return loaded;
  }
}

export function applyBooth(config: BoothConfig) {
  document.documentElement.style.setProperty('--booth-accent', config.accent);
  for (const id of ['booth-name', 'marquee-booth']) {
    const name = document.getElementById(id);
    if (name) name.textContent = config.name;
  }
  for (const id of ['booth-mark', 'marquee-mark']) {
    const mark = document.getElementById(id);
    if (!mark) continue;
    if (!config.logo) {
      mark.replaceChildren();
      mark.dataset.logo = '';
      delete mark.dataset.logoFailed;
      continue;
    }
    if (mark.dataset.logo === config.logo) continue;
    mark.replaceChildren();
    mark.dataset.logo = config.logo;
    delete mark.dataset.logoFailed;
    const image = document.createElement('img');
    image.alt = '';
    image.onerror = () => {
      mark.dataset.logoFailed = config.logo;
      image.remove();
    };
    image.src = config.logo;
    mark.append(image);
  }
  setBoothBest(config);
}

// null is a successful empty read, undefined means the board is unavailable.
export function liveTarget(config: BoothConfig, dailyBest?: number | null) {
  if (config.best === 0) return '';
  const target = config.best ?? dailyBest;
  return target === null || target === 0 ? 'None' : target?.toLocaleString('en') ?? '';
}

export function setBoothBest(config: BoothConfig, dailyBest?: number | null) {
  const score = config.best ?? dailyBest ?? null;
  const label = score === null || score <= 0 ? '' : `Score to beat ${score.toLocaleString('en')}`;
  for (const id of ['booth-best', 'playbill-best']) {
    const best = document.getElementById(id);
    if (best) best.textContent = label;
  }
  const liveBest = document.getElementById('play-best');
  const livePoints = document.getElementById('play-best-points');
  if (liveBest && livePoints) {
    const target = liveTarget(config, dailyBest);
    liveBest.hidden = !target;
    livePoints.textContent = target;
  }
}