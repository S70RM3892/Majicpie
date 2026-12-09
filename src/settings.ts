import { useSyncExternalStore } from 'react';

/** 端末ごとの便利設定。対局中いつでも変えられる。 */
export interface Prefs {
  /** アシスト: off=なし / hint=おすすめの捨て牌だけ / full=おすすめ・待ち・役の見込み・危険牌 */
  assist: 'off' | 'hint' | 'full';
  /** 手牌の牌に意味（答え）を小さく出す */
  showMeaning: boolean;
  /** 演出の量 */
  fx: 'max' | 'normal' | 'low';
  /** 効果音の音量 0〜1（0 は無音） */
  sound: number;
  /** 振動（対応端末のみ） */
  haptics: boolean;
  cpuSpeed: 'fast' | 'normal' | 'slow';
  /** 捨て方: double=2 回押し / single=1 回押し */
  tapDiscard: 'double' | 'single';
  /** 正解表示・倒牌・カットインを自動で進める */
  autoNext: boolean;
  /** 問題の制限時間（秒）。0 は無制限 */
  quizSeconds: number;
  /** 和了できるときに自動で和了る */
  autoWin: boolean;
  /** 文字を大きく */
  bigText: boolean;
  /** 色弱（赤と緑が見分けにくい）向け: 赤/緑に頼る色を青/朱に替え、牌の刻印の色を塗り方でも区別する */
  colorSafe: boolean;
  /** 1 日の対局の上限（0 は無制限）。息抜きが勉強と睡眠を削らないように */
  dailyGames: number;
  /** 23 時から 5 時は新しい対局を始めない */
  nightStop: boolean;
  /** 対局中に道場を開いているとき、自分の番が来たら卓に戻す */
  dojoAutoBack: boolean;
}

export const DEFAULT_PREFS: Prefs = {
  assist: 'hint',
  showMeaning: false,
  fx: 'max',
  sound: 0.6,
  haptics: true,
  cpuSpeed: 'normal',
  tapDiscard: 'double',
  autoNext: false,
  quizSeconds: 0,
  autoWin: false,
  bigText: false,
  colorSafe: false,
  dailyGames: 3,
  nightStop: true,
  dojoAutoBack: true,
};

const KEY = 'majicpie.prefs.v1';
const listeners = new Set<() => void>();
let cache: Prefs | null = null;

export function getPrefs(): Prefs {
  if (cache) return cache;
  try {
    cache = { ...DEFAULT_PREFS, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Prefs>) };
  } catch {
    cache = { ...DEFAULT_PREFS };
  }
  return cache;
}

export function setPrefs(patch: Partial<Prefs>): void {
  cache = { ...getPrefs(), ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {
    // 保存できなくても遊べる
  }
  listeners.forEach((f) => f());
}

function subscribe(f: () => void): () => void {
  listeners.add(f);
  return () => listeners.delete(f);
}

export function usePrefs(): Prefs {
  return useSyncExternalStore(subscribe, getPrefs);
}
