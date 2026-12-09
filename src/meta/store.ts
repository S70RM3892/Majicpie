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
  /** 実績の判定に使う細かい回数（firsts, pulls, coinsEarned, y:リーチ など） */
  ext: Record<string, number>;
}

const KEY = 'majicpie.meta.v1';
const listeners = new Set<() => void>();

function fresh(): MetaSave {
  return {
    coins: 300,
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
    ext: {},
  };
}

function load(): MetaSave {
  const base = fresh();
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<MetaSave> | null;
    if (!raw || typeof raw !== 'object') return base;
    const s: MetaSave = { ...base, ...raw, counters: { ...base.counters, ...raw.counters }, ext: { ...raw.ext } };
    // 消えたスキンや壊れた値で落ちないように整える
    s.owned = [...new Set([...DEFAULT_IDS, ...(Array.isArray(raw.owned) ? raw.owned : []).filter((id) => BY_ID.has(id))])];
    s.equipped = { ...DEFAULTS };
    for (const slot of SLOTS) {
      const id = raw.equipped?.[slot];
      if (id && s.owned.includes(id) && BY_ID.get(id)?.slot === slot) s.equipped[slot] = id;
    }
    s.achievements = Array.isArray(raw.achievements) ? raw.achievements : [];
    for (const k of ['coins', 'xp', 'level', 'pity', 'days', 'bestLogin', 'loginStreak'] as const) if (!Number.isFinite(s[k])) s[k] = base[k];
    return s;
  } catch {
    return base;
  }
}

let state: MetaSave | null = null;

export function current(): MetaSave {
  return (state ??= load());
}

export function commit(next: MetaSave): void {
  state = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // 保存できなくても遊べる
  }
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
    state = load();
    applySkins();
    listeners.forEach((f) => f());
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
  commit(d);
  applySkins();
  return true;
}

/** 実績や回数の確認用に、全部消して最初からにする（記録の画面のボタンからは呼ばない） */
export function resetMeta(): void {
  commit(fresh());
  applySkins();
}
