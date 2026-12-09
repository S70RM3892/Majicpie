// 間隔反復の記録を localStorage に保存する。読めない・書けないときは空として続ける。
import type { Card, Cards } from './srs';

type Store = Record<string, Cards>;
const KEY = 'majicpie.srs.v1';
let cache: Store | null = null;

function load(): Store {
  if (cache) return cache;
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as unknown;
    cache = raw && typeof raw === 'object' ? (raw as Store) : {};
  } catch {
    cache = {};
  }
  return cache;
}

export function cardsOf(deckId: string): Cards {
  return load()[deckId] ?? {};
}

/** 全デッキの記録（同期と集計に使う） */
export function allCards(): Record<string, Cards> {
  return load();
}

/** 記録を丸ごと入れ替える（同期で合成したあと） */
export function replaceCards(next: Record<string, Cards>): void {
  cache = next;
  write();
}

function write(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(load()));
  } catch {
    // 保存できなくても特訓は続けられる
  }
}

export function saveCard(deckId: string, face: string, card: Card): void {
  const store = load();
  (store[deckId] ??= {})[face] = card;
  write();
}

/** 特訓の設定（出題の形と問題数） */
export interface DrillPrefs {
  format: 'mix' | 'meaning' | 'reverse' | 'family' | 'odd' | 'meld' | 'type';
  /** 0 は「今日の期限の分ぜんぶ」 */
  count: number;
}

const PREFS_KEY = 'majicpie.drill.v1';

export function getDrillPrefs(): DrillPrefs {
  try {
    return { format: 'mix', count: 10, ...(JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}') as Partial<DrillPrefs>) };
  } catch {
    return { format: 'mix', count: 10 };
  }
}

export function setDrillPrefs(p: DrillPrefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(p));
  } catch {
    // 保存できなくてもよい
  }
}
