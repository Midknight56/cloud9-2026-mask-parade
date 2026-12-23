interface Playbill {
  day: string;
  alias: string;
  points: number;
  bonus: number;
  hits: number;
  perfect: number;
  answerMs: number;
  found: number[];
}

const ACTS = [
  { name: 'The Opening Bow', lightCount: 1 },
  { name: 'The Velvet Waltz', lightCount: 1 },
  { name: 'The Paper Garden', lightCount: 2 },
  { name: 'The Lantern Knot', lightCount: 2 },
  { name: 'The Ribbon Reel', lightCount: 2 },
  { name: 'The Grand Masquerade', lightCount: 2 },
];
// The most a run can give: 100 for each lantern and 50 for the speed of each dance.
const TOP_SCORE = ACTS.reduce((sum, act) => sum + act.lightCount * 100 + 50, 0);
const PLAYBILL_KEYS = ['ver', 'day', 'who', 'pts', 'bon', 'hit', 'prf', 'ms', 'fnd'];

function validDay(day: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/u.exec(day);
  if (!match) return false;
  const [year, month, date] = match.slice(1).map(Number);
  if (month < 1 || month > 12) return false;
  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return date >= 1 && date <= daysInMonth[month - 1];
}

function validPlaybill(value: unknown): value is Playbill {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const candidate = value as Record<string, unknown>;
  if (typeof candidate.day !== 'string' || !validDay(candidate.day)) return false;
  if (typeof candidate.alias !== 'string' || !/^[A-Za-z0-9 ]{1,24}$/u.test(candidate.alias)) return false;
  if (!Array.isArray(candidate.found) || candidate.found.length !== ACTS.length) return false;
  const found: unknown[] = Array.from(candidate.found);
  if (!found.every((count, index): count is number =>
    typeof count === 'number' && Number.isInteger(count) && count >= 0 && count <= ACTS[index].lightCount)) return false;
  const hits = found.reduce((sum: number, count: number) => sum + count, 0);
  const perfect = found.filter((count, index) => count === ACTS[index].lightCount).length;
  return candidate.hits === hits
    && candidate.perfect === perfect
    && Number.isInteger(candidate.perfect)
    && candidate.perfect <= 6
    && Number.isInteger(candidate.bonus)
    && Number(candidate.bonus) >= 0
    && Number(candidate.bonus) <= 300
    && Number(candidate.bonus) <= 50 * perfect
    && candidate.points === hits * 100 + Number(candidate.bonus)
    && Number.isInteger(candidate.answerMs)
    && Number(candidate.answerMs) >= 0
    && Number(candidate.answerMs) <= 18000;
}

function parseInteger(value: string): number | null {
  if (!/^(?:0|[1-9]\d*)$/u.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

function readPlaybill(fragment: string): Playbill | null {
  const content = fragment.startsWith('#') ? fragment.slice(1) : fragment;
  const pairs = content.split('&');
  const fields = new Map<string, string>();
  for (const pair of pairs) {
    const separator = pair.indexOf('=');
    if (separator <= 0 || pair.indexOf('=', separator + 1) >= 0) return null;
    const key = pair.slice(0, separator);
    if (!PLAYBILL_KEYS.includes(key) || fields.has(key)) return null;
    fields.set(key, pair.slice(separator + 1));
  }
  if (fields.size !== PLAYBILL_KEYS.length || fields.get('ver') !== '1') return null;
  const day = fields.get('day');
  const encodedAlias = fields.get('who');
  const pointText = fields.get('pts');
  const bonusText = fields.get('bon');
  const hitText = fields.get('hit');
  const perfectText = fields.get('prf');
  const answerMsText = fields.get('ms');
  const foundText = fields.get('fnd');
  if (day === undefined || encodedAlias === undefined || pointText === undefined || bonusText === undefined
    || hitText === undefined || perfectText === undefined || answerMsText === undefined || foundText === undefined) return null;
  let alias: string;
  try { alias = decodeURIComponent(encodedAlias); }
  catch { return null; }
  const points = parseInteger(pointText);
  const bonus = parseInteger(bonusText);
  const hits = parseInteger(hitText);
  const perfect = parseInteger(perfectText);
  const answerMs = parseInteger(answerMsText);
  const foundParts = foundText.split(',');
  if (points === null || bonus === null || hits === null || perfect === null || answerMs === null
    || foundParts.length !== ACTS.length) return null;
  const found = foundParts.map(parseInteger);
  if (found.some(count => count === null)) return null;
  const card: Playbill = { day, alias, points, bonus, hits, perfect, answerMs, found: found as number[] };
  return validPlaybill(card) ? card : null;
}

async function boothConfig(): Promise<{ name: string; accent: string; best: number | null }> {
  const fallback = { name: 'Cloud9 x JetBrains booth', accent: '#c9a24a', best: null };
  try {
    const response = await fetch('./booth.json', { cache: 'no-store' });
    if (!response.ok) return fallback;
    const value: unknown = await response.json();
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return fallback;
    const data = value as Record<string, unknown>;
    const name = typeof data.name === 'string' && data.name.trim() ? data.name.trim().slice(0, 40) : fallback.name;
    const accent = typeof data.accent === 'string' && /^#[a-fA-F0-9]{6}$/u.test(data.accent) ? data.accent : fallback.accent;
    const best = typeof data.best === 'number' && Number.isInteger(data.best) && data.best >= 0 && data.best <= TOP_SCORE ? data.best : null;
    return { name, accent, best };
  } catch { return fallback; }
}

function detail(label: string, value: string, id?: string): HTMLElement {
  const row = document.createElement('div');
  const term = document.createElement('dt');
  const description = document.createElement('dd');
  term.textContent = label;
  description.textContent = value;
  if (id) description.id = id;
  row.append(term, description);
  return row;
}

async function renderPlaybill() {
  const config = await boothConfig();
  document.documentElement.style.setProperty('--booth-accent', config.accent);
  document.getElementById('playbill-booth')!.textContent = config.name;
  document.getElementById('playbill-best')!.textContent = config.best === null ? '' : `Score to beat ${config.best.toLocaleString('en')}`;
  const card = readPlaybill(location.hash);
  if (!card) return;
  document.getElementById('playbill-invalid')!.hidden = true;
  const content = document.getElementById('playbill-content')!;
  content.hidden = false;
  document.getElementById('playbill-alias')!.textContent = card.alias;
  document.getElementById('playbill-data')!.replaceChildren(
    detail('Day', card.day),
    detail('Total points', card.points.toLocaleString('en'), 'playbill-points'),
    detail('Lanterns found', String(card.hits)),
    detail('Perfect dances', `${card.perfect} of 6`),
    detail('Speed bonus', `+${card.bonus}`),
    detail('Answer time', `${(card.answerMs / 1000).toFixed(1)} seconds`),
  );
  document.getElementById('playbill-dances')!.replaceChildren(...card.found.map((found, index) => {
    const item = document.createElement('li');
    item.textContent = `${ACTS[index].name}: ${found} / ${ACTS[index].lightCount}`;
    return item;
  }));
}

void renderPlaybill();