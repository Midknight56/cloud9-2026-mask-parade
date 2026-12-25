import { COURSE } from '../dance/paths.ts';
import type { PlayEvent } from '../play/phases.ts';
import { VERSION } from '../version.ts';

export const DB_NAME = 'mask-parade-booth';
export const KEEP_DAYS = 7;
export const LEASE_MS = 6500;
const LEASE_KEY = 'play-seat';
const DB_VERSION = 1;

export function isOperatorStage(search: string): boolean {
  const params = new URLSearchParams(search);
  const values = params.getAll('operator');
  return !params.has('marquee') && values.length === 1 && values[0] === '1';
}

// Only an explicit stage launch enables manual clearing. Never persist this in booth preferences.
export const OPERATOR_SESSION = isOperatorStage(globalThis.location?.search ?? '');

export interface Entry {
  key: string;
  board: string;
  day: string;
  finish: number;
  alias: string;
  points: number;
  answerMs: number;
  bonus: number;
  hits: number;
  perfect: number;
}
export interface Ticket { entry: Entry; seed: string; log: PlayEvent[]; }
export interface Place extends Entry { rank: number; }
type Lease = { owner: string; expires: number };

export function isValidInitials(initials: unknown): initials is string {
  return typeof initials === 'string' && /^[A-Z]{1,3}$/u.test(initials);
}

export function localDay(date = new Date()): string {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(part => String(part).padStart(2, '0')).join('-');
}

export const boardKey = (day: string) => `mask-parade/${VERSION}/${COURSE}/${day}`;
export const ticketKey = (day: string, runId: string) => `${boardKey(day)}/${runId}`;

function expirationDay() {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - KEEP_DAYS + 1);
  return localDay(cutoff);
}

const NAMES = ['Copper Wren', 'Paper Hare', 'Amber Finch', 'Velvet Fox', 'Ivory Lark', 'Russet Moth', 'Silver Rook', 'Golden Plover'];
export function alias(runId: string): string {
  const slot = Number.parseInt(runId.slice(0, 4), 16);
  const suffix = Number.parseInt(runId.slice(4, 8), 16) % 900 + 100;
  return `${NAMES[slot % NAMES.length]} ${suffix}`;
}

export function rankEntries(entries: Entry[]): Place[] {
  let rank = 1;
  return [...entries].sort((a, b) => {
    const scoreOrder = b.points - a.points;
    if (scoreOrder) return scoreOrder;
    const aAnswerMs = a.answerMs ?? Infinity;
    const bAnswerMs = b.answerMs ?? Infinity;
    if (aAnswerMs !== bAnswerMs) return aAnswerMs < bAnswerMs ? -1 : 1;
    return a.finish - b.finish || a.key.localeCompare(b.key);
  }).map((entry, index, sorted) => {
    if (index > 0) {
      const previous = sorted[index - 1];
      if (entry.points !== previous.points || (entry.answerMs ?? Infinity) !== (previous.answerMs ?? Infinity)) rank = index + 1;
    }
    return { ...entry, rank };
  });
}

function request<T>(operation: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    operation.onsuccess = () => resolve(operation.result);
    operation.onerror = () => reject(operation.error ?? new Error('Storage request failed'));
  });
}

function complete(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error ?? new Error('Storage transaction stopped'));
    transaction.onerror = () => reject(transaction.error ?? new Error('Storage transaction failed'));
  });
}

export class BoothStore {
  private readonly openJobs = new Set<IDBTransaction>();
  private asleep = false;
  private naps = 0;
  private awake = Promise.resolve();
  private wakeUp?: () => void;
  private constructor(private readonly db: IDBDatabase) {}

  static async open(): Promise<BoothStore> {
    const opening = indexedDB.open(DB_NAME, DB_VERSION);
    opening.onupgradeneeded = () => {
      opening.result.createObjectStore('meta');
      const results = opening.result.createObjectStore('results', { keyPath: 'key' });
      results.createIndex('board', 'board');
      opening.result.createObjectStore('staff', { keyPath: 'key' });
    };
    let timer = 0;
    let timedOut = false;
    const openingDb = request(opening).then(db => {
      if (timedOut) {
        db.close();
        throw new Error('Booth storage opened after its timeout');
      }
      return db;
    });
    try {
      const db = await Promise.race([openingDb, new Promise<never>((_, reject) => {
        timer = globalThis.setTimeout(() => {
          timedOut = true;
          reject(new Error('Booth storage could not open'));
        }, 2400) as unknown as number;
      })]);
      db.onversionchange = () => db.close();
      return new BoothStore(db);
    } finally {
      clearTimeout(timer);
    }
  }

  close() { this.db.close(); }

  private begin(tables: string | string[], mode: IDBTransactionMode, options?: IDBTransactionOptions): IDBTransaction {
    if (this.asleep) throw new Error('The page went to sleep');
    const tx = this.db.transaction(tables, mode, options);
    this.openJobs.add(tx);
    for (const end of ['complete', 'abort']) tx.addEventListener(end, () => this.openJobs.delete(tx));
    return tx;
  }

  // The browser can keep a page that the guest leaves, for the Back button. That page sleeps at once, also in the middle of a
  // store job. In Safari every other page then waits behind that job. So the page stops its jobs before it sleeps.
  sleep() {
    if (this.asleep) return;
    this.asleep = true;
    this.naps++;
    this.awake = new Promise(resolve => { this.wakeUp = resolve; });
    for (const tx of this.openJobs) {
      try { tx.abort(); } catch { /* this job is already at its end */ }
    }
  }

  wake() {
    this.asleep = false;
    this.wakeUp?.();
  }

  // The guest can leave in the moment of a save. A save that the sleep stopped starts again when the page wakes.
  private async lasting<T>(save: () => Promise<T>): Promise<T> {
    for (;;) {
      await this.awake;
      const naps = this.naps;
      try { return await save(); } catch (error) {
        if (naps === this.naps) throw error;
      }
    }
  }

  async claim(owner: string, now = Date.now()): Promise<boolean> {
    const tx = this.begin('meta', 'readwrite');
    const store = tx.objectStore('meta');
    const changed = complete(tx);
    const task = async () => {
      const lease = await request<Lease | undefined>(store.get(LEASE_KEY));
      if (lease && lease.owner !== owner && lease.expires > now) return false;
      await request(store.put({ owner, expires: now + LEASE_MS } satisfies Lease, LEASE_KEY));
      return true;
    };
    const [accepted] = await Promise.all([task(), changed]);
    return accepted;
  }

  async relinquish(owner: string) {
    const tx = this.begin('meta', 'readwrite');
    const store = tx.objectStore('meta');
    const changed = complete(tx);
    const task = async () => {
      const lease = await request<Lease | undefined>(store.get(LEASE_KEY));
      if (lease?.owner === owner) await request(store.delete(LEASE_KEY));
    };
    await Promise.all([task(), changed]);
  }

  seal(owner: string, ticket: Ticket, liveDay = localDay()) {
    return this.lasting(() => this.sealOnce(owner, ticket, liveDay));
  }

  private async sealOnce(owner: string, ticket: Ticket, liveDay: string): Promise<'saved' | 'duplicate' | 'lost-seat'> {
    const tx = this.begin(['meta', 'results', 'staff'], 'readwrite', { durability: 'strict' });
    const changed = complete(tx);
    const task = async () => {
      const scores = tx.objectStore('results');
      const meta = tx.objectStore('meta');
      const lease = await request<Lease | undefined>(meta.get(LEASE_KEY));
      if (lease?.owner !== owner) return 'lost-seat' as const;
      // Recover an expired renewal only if no other tab has acquired the seat.
      // This runs in the same transaction as the score, so a transfer cannot race it.
      const expires = Date.now() + LEASE_MS;
      await request(meta.put({ owner, expires } satisfies Lease, LEASE_KEY));
      if (await request<Entry | undefined>(scores.get(ticket.entry.key))) return 'duplicate' as const;
      await request(scores.add(ticket.entry));
      if (ticket.entry.day === liveDay) {
        await request(tx.objectStore('staff').add({ key: ticket.entry.key, day: ticket.entry.day, seed: ticket.seed, log: ticket.log }));
      }
      return 'saved' as const;
    };
    const sealed = task().catch(error => {
      try { tx.abort(); } catch { /* an asynchronous IDB error may already have aborted */ }
      throw error;
    });
    const [result] = await Promise.all([sealed, changed]);
    return result;
  }

  async standings(day = localDay()): Promise<Place[]> {
    const tx = this.begin('results', 'readonly');
    return rankEntries(await request<Entry[]>(tx.objectStore('results').index('board').getAll(boardKey(day))));
  }

  async setAlias(key: string, initials: string) {
    return isValidInitials(initials) ? this.lasting(() => this.setAliasOnce(key, initials)) : 'missing';
  }

  private async setAliasOnce(key: string, initials: string): Promise<'saved' | 'missing'> {
    const tx = this.begin('results', 'readwrite', { durability: 'strict' });
    const changed = complete(tx);
    const task = async () => {
      const results = tx.objectStore('results');
      const entry = await request<Entry | undefined>(results.get(key));
      if (!entry || entry.key !== key || entry.board !== boardKey(entry.day) || !key.startsWith(`${entry.board}/`)) return 'missing' as const;
      entry.alias = initials;
      await request(results.put(entry));
      return 'saved' as const;
    };
    const updated = task().catch(error => {
      try { tx.abort(); } catch { /* an asynchronous IDB error may already have aborted */ }
      throw error;
    });
    const [result] = await Promise.all([updated, changed]);
    return result;
  }

  async purge(day = localDay()) {
    const tx = this.begin(['results', 'staff'], 'readwrite');
    this.removeOld(tx, day, expirationDay());
    await complete(tx);
  }

  async clearDay(day: string, owner: string) {
    if (!OPERATOR_SESSION) throw new DOMException('Only the operator stage can clear scores.', 'NotAllowedError');
    // A confirmation dialog may outlive its day or its play seat.
    const tx = this.begin(['meta', 'results', 'staff'], 'readwrite');
    const changed = complete(tx);
    const check = request<Lease | undefined>(tx.objectStore('meta').get(LEASE_KEY)).then(lease => {
      if (!lease || lease.owner !== owner || lease.expires <= Date.now() || day !== localDay()) {
        throw new Error('The play seat or booth day changed.');
      }
      this.removeOld(tx, day, '', true);
    });
    await Promise.all([check, changed]);
  }

  private removeOld(tx: IDBTransaction, day: string, cutoff: string, clearDay = false) {
    const sweep = (name: 'results' | 'staff') => {
      const cursor = tx.objectStore(name).openCursor();
      cursor.onsuccess = () => {
        const position = cursor.result;
        if (!position) return;
        const row = position.value as Pick<Entry, 'day' | 'board'>;
        const remove = clearDay
          ? row.day === day && (name === 'staff' ? String(position.primaryKey).startsWith(boardKey(day) + '/') : row.board === boardKey(day))
          : name === 'staff' ? row.day !== day : row.day < cutoff;
        if (remove) position.delete();
        position.continue();
      };
    };
    sweep('results');
    sweep('staff');
  }
}
