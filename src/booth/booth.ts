import { ACTS } from '../dance/paths.ts';
import { qrcodegen } from './qrcodegen.ts';

export interface BoothConfig {
  name: string;
  accent: string;
  logo: string;
  best: number | null;
  site: string;
  pin: string;
}

// The most a run can give: 100 for each lantern and 50 for the speed of each dance.
export const TOP_SCORE = ACTS.reduce((sum, act) => sum + act.lightCount * 100 + 50, 0);

const DEFAULT_CONFIG: BoothConfig = {
  name: 'Cloud9 x JetBrains booth',
  accent: '#c9a24a',
  logo: '',
  best: null,
  site: '',
  pin: '',
};

export function parseBoothConfig(value: unknown): BoothConfig {
  const config = typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
  const name = typeof config.name === 'string' ? Array.from(config.name.trim()).slice(0, 40).join('') : null;
  const accent = typeof config.accent === 'string' && /^#[0-9a-fA-F]{6}$/u.test(config.accent)
    ? config.accent
    : DEFAULT_CONFIG.accent;
  const logo = typeof config.logo === 'string'
    && /^[A-Za-z0-9_.\-/]*$/u.test(config.logo)
    && !config.logo.startsWith('/')
    && !config.logo.split('/').includes('..')
    && !config.logo.includes('//')
    ? config.logo
    : '';
  const best = typeof config.best === 'number' && Number.isInteger(config.best) && config.best >= 0 && config.best <= TOP_SCORE
    ? config.best
    : null;
  let site = '';
  if (typeof config.site === 'string' && /^https?:\/\//u.test(config.site) && !/\s/u.test(config.site)) {
    const delimiter = config.site.search(/[?#]/u);
    site = (delimiter < 0 ? config.site : config.site.slice(0, delimiter)).replace(/\/+$/u, '');
  }
  const pin = typeof config.pin === 'string' && /^\d{4}$/u.test(config.pin) ? config.pin : '';

  return {
    name: name || DEFAULT_CONFIG.name,
    accent,
    logo,
    best,
    site,
    pin,
  };
}

export interface PinState {
  misses: number;
  lockedUntil: number;
}

export function tryPin(
  typed: unknown,
  config: BoothConfig,
  state: PinState,
  now: number,
): { ok: boolean; why: 'ok' | 'no-pin' | 'locked' | 'wrong'; state: PinState } {
  const nextState = { misses: state.misses, lockedUntil: state.lockedUntil };
  if (!config.pin) return { ok: false, why: 'no-pin', state: nextState };
  if (now < state.lockedUntil) return { ok: false, why: 'locked', state: nextState };
  if (typeof typed === 'string' && typed === config.pin) {
    return { ok: true, why: 'ok', state: { misses: 0, lockedUntil: 0 } };
  }
  const misses = state.misses + 1;
  if (misses >= 3) {
    return { ok: false, why: 'wrong', state: { misses: 0, lockedUntil: now + 45000 } };
  }
  return { ok: false, why: 'wrong', state: { misses, lockedUntil: state.lockedUntil } };
}

export interface Playbill {
  day: string;
  alias: string;
  points: number;
  bonus: number;
  hits: number;
  perfect: number;
  answerMs: number;
  found: number[];
}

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
  if (typeof candidate.alias !== 'string') return false;
  // Aliases are ASCII (a bird or animal name and a number). That keeps the QR code small.
  if (!/^[A-Za-z0-9 ]{1,24}$/u.test(candidate.alias)) return false;
  if (!Array.isArray(candidate.found) || candidate.found.length !== ACTS.length) return false;
  const found: unknown[] = Array.from(candidate.found);
  if (!found.every((count, index): count is number =>
    typeof count === 'number' && Number.isInteger(count) && count >= 0 && count <= ACTS[index].lightCount)) {
    return false;
  }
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

export function playbillFragment(card: Playbill): string {
  if (!validPlaybill(card)) throw new RangeError('Invalid playbill');
  return [
    'ver=1',
    `day=${card.day}`,
    `who=${encodeURIComponent(card.alias)}`,
    `pts=${card.points}`,
    `bon=${card.bonus}`,
    `hit=${card.hits}`,
    `prf=${card.perfect}`,
    `ms=${card.answerMs}`,
    `fnd=${card.found.join(',')}`,
  ].join('&');
}

function parseInteger(value: string): number | null {
  if (!/^(?:0|[1-9]\d*)$/u.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

export function readPlaybill(fragment: string): Playbill | null {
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
    || hitText === undefined || perfectText === undefined || answerMsText === undefined || foundText === undefined) {
    return null;
  }
  let alias: string;
  try {
    alias = decodeURIComponent(encodedAlias);
  } catch {
    return null;
  }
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
  const card: Playbill = {
    day,
    alias,
    points,
    bonus,
    hits,
    perfect,
    answerMs,
    found: found as number[],
  };
  return validPlaybill(card) ? card : null;
}

export function playbillLink(config: BoothConfig, origin: string, card: Playbill): string {
  return `${config.site || origin}/playbill.html#${playbillFragment(card)}`;
}

export function qrMatrix(text: string): boolean[][] {
  const code = qrcodegen.QrCode.encodeText(text, qrcodegen.QrCode.Ecc.MEDIUM);
  return Array.from({ length: code.size }, (_, y) =>
    Array.from({ length: code.size }, (_, x) => code.getModule(x, y)));
}

export function initialsOf(text: string): string {
  return text.toUpperCase().replace(/[^A-Z]/gu, '').slice(0, 3);
}

export function canTakeInitials(rank: number): boolean {
  return Number.isInteger(rank) && rank >= 1 && rank <= 10;
}

export const INITIALS_MS = 10000;
export const QR_QUIET = 4;