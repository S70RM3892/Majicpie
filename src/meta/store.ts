// 育成の状態と保存。React からは useSyncExternalStore で読む。
import { useSyncExternalStore } from 'react';
import type { MetaState, SkinSlot } from './index';
import { BY_ID, DEFAULTS, DEFAULT_IDS, SLOTS, skinVars } from './skins';

export interface MetaSave extends MetaState {
  /** 天井まで: 最後の SSR からの回数 */
  pity: number;
  /** 最後に daily を受け取った日（YYYY-MM-DD） */
  lastDaily: string;
  /** 累計のログイン日数・最長の連続ログイン */
  days: number;
  bestLogin: number;
  /**
   * 実績の判定に使う細かい回数（firsts, y:リーチ など）と、スタンプの帳簿。
   * stampsEarned / stampsSpent（stamps = 差）、econ（2 = スタンプ制へ移行済み）、
   * reviews / chests（たまった箱の累計）/ chestIdx（開けた箱の数）、dojoRC / dojoFirm（道場の累計の最大）、
   * equipAt（装備を変えた時刻。同期で新しい側を採る）
   */
  ext: Record<string, number>;
}

const KEY = 'majicpie.meta.v1';
const listeners = new Set<() => void>();

function fresh(): MetaSave {
  return {
    coins: 0,
    stamps: 0,
    xp: 0,
    level: 1,
    owned: [...DEFAULT_IDS],
    equipped: { ...DEFAULTS },
    loginStreak: 0,
    counters: { quizOk: 0, quizNg: 0, bestStreak: 0, games: 0, wins: 0, bestTotal: 0, bestYaku: '', yakuman: 0, drills: 0 },
    achievements: [],
    pity: 0,
    lastDaily: '',
    days: 0,
    bestLogin: 0,
    ext: { econ: 2 },
  };
}

/** stamps を帳簿（earned - spent）に合わせる */
export function syncStamps(s: MetaSave): void {
  const earned = Math.max(0, Math.floor(s.ext.stampsEarned ?? 0));
  const spent = Math.max(0, Math.floor(s.ext.stampsSpent ?? 0));
  s.ext.stampsEarned = earned;
  s.ext.stampsSpent = spent;
  s.stamps = Math.max(0, earned - spent);
}

export function earnStamps(s: MetaSave, n: number): void {
  if (n <= 0) return;
  s.ext.stampsEarned = (s.ext.stampsEarned ?? 0) + n;
  syncStamps(s);
}

export function spendStamps(s: MetaSave, n: number): boolean {
  syncStamps(s);
  if ((s.stamps ?? 0) < n) return false;
  s.ext.stampsSpent = (s.ext.stampsSpent ?? 0) + n;
  syncStamps(s);
  return true;
}

/**
 * コインとガチャの時代の保存を 1 度だけスタンプへ移す（50 コイン = 1 個）。
 * 持っているスキンはそのまま。移したら ext.econ = 2。
 */
export function migrate(s: MetaSave, rawStamps?: number): boolean {
  if (s.ext.econ === 2) return false;
  if (s.ext.stampsEarned === undefined) s.ext.stampsEarned = Math.max(0, Math.floor(Number(rawStamps) || 0)) + (s.ext.stampsSpent ?? 0);
  s.ext.stampsEarned += Math.floor(Math.max(0, s.coins) / 50);
  s.coins = 0;
  s.ext.econ = 2;
  return true;
}

let migrated = false;

function load(): MetaSave {
  const base = fresh();
  migrated = false;
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<MetaSave> | null;
    if (!raw || typeof raw !== 'object') return base;
    const s: MetaSave = { ...base, ...raw, counters: { ...base.counters, ...raw.counters }, ext: {} };
    for (const [k, v] of Object.entries(raw.ext ?? {})) if (Number.isFinite(v)) s.ext[k] = v;
    // 消えたスキンや壊れた値で落ちないように整える
    s.owned = [...new Set([...DEFAULT_IDS, ...(Array.isArray(raw.owned) ? raw.owned : []).filter((id) => BY_ID.has(id))])];
    s.equipped = { ...DEFAULTS };
    for (const slot of SLOTS) {
      const id = raw.equipped?.[slot];
      if (id && s.owned.includes(id) && BY_ID.get(id)?.slot === slot) s.equipped[slot] = id;
    }
    s.achievements = Array.isArray(raw.achievements) ? raw.achievements : [];
    for (const k of ['coins', 'xp', 'level', 'pity', 'days', 'bestLogin', 'loginStreak'] as const) if (!Number.isFinite(s[k])) s[k] = base[k];
    migrated = migrate(s, raw.stamps);
    syncStamps(s);
    return s;
  } catch {
    return base;
  }
}

let state: MetaSave | null = null;

export function current(): MetaSave {
  if (!state) {
    state = load();
    // 移行した結果はすぐ書いておく（2 度移さないため）
    if (migrated) save(state);
  }
  return state;
}

function save(s: MetaSave): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // 保存できなくても遊べる
  }
}

/** 保存から読み直す（試験と、別のタブの変更の反映に使う） */
export function reloadMeta(): void {
  state = load();
  if (migrated) save(state);
  listeners.forEach((f) => f());
}

export function commit(next: MetaSave): void {
  syncStamps(next);
  state = next;
  save(next);
  listeners.forEach((f) => f());
}

/** 書き換え用の深い写し */
export function draft(): MetaSave {
  const s = current();
  return { ...s, owned: [...s.owned], equipped: { ...s.equipped }, counters: { ...s.counters }, achievements: [...s.achievements], ext: { ...s.ext } };
}

export function subscribe(f: () => void): () => void {
  listeners.add(f);
  return () => listeners.delete(f);
}

export function useMetaSave(): MetaSave {
  return useSyncExternalStore(subscribe, current, current);
}

// 別のタブで遊んだ分も反映する
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY) return;
    reloadMeta();
    applySkins();
  });
}

export function applySkins(): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement.style;
  for (const [k, v] of Object.entries(skinVars(current().equipped))) root.setProperty(k, v);
}

export function equip(id: string): boolean {
  const skin = BY_ID.get(id);
  const s = current();
  if (!skin || !s.owned.includes(id)) return false;
  const d = draft();
  d.equipped[skin.slot as SkinSlot] = id;
  d.ext.equipAt = Date.now();
  commit(d);
  applySkins();
  return true;
}

/** 実績や回数の確認用に、全部消して最初からにする（記録の画面のボタンからは呼ばない） */
export function resetMeta(): void {
  commit(fresh());
  applySkins();
}
