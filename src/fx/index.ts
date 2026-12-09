// 演出と効果音の接続口。この export の名前と型は変えないこと（Game.tsx などが使う）。
// 粒は engine.ts（全画面 canvas 1 枚）、音は audio.ts（WebAudio で合成）、
// 出来事ごとの組み合わせは recipes.ts、画面の部品は components.tsx。
import './fx.css';
import { charge, run } from './recipes';

export type FxName =
  | 'draw' | 'discard' | 'select'
  | 'correct' | 'wrong' | 'combo'
  | 'pon' | 'riichi' | 'tenpai'
  | 'win' | 'bigwin' | 'yakuman' | 'lose' | 'drawGame'
  | 'coin' | 'levelup' | 'achievement'
  | 'gachaN' | 'gachaR' | 'gachaSR' | 'gachaSSR'
  | 'fever';

export interface FxOpts {
  /** 画面上の位置（px）。無ければ中央 */
  x?: number;
  y?: number;
  /** 粒が飛んでくる元の位置（ポンで取った牌の場所など） */
  fromX?: number;
  fromY?: number;
  /** 0〜1。強さ（粒の数・揺れの大きさ） */
  power?: number;
  /** combo の数など、演出に出す文字 */
  text?: string;
}

/** 粒・閃光・画面の揺れ・効果音・振動をまとめて出す。設定（演出の量・音量・振動）は中で読む。 */
export function fx(name: FxName, opts?: FxOpts): void {
  try {
    run(name, opts);
  } catch {
    // 演出の失敗で遊びを止めない
  }
}

/**
 * 溜め（ガチャの開封前など）: seconds 秒、粒が 1 点に吸い込まれ、音が上がっていく。
 * 溜め終わりに fx('gachaSSR') などを呼ぶ。
 */
export function fxCharge(seconds = 1, opts?: FxOpts): void {
  try {
    charge(seconds, opts);
  } catch {
    // 同上
  }
}

/** 要素の中心の座標（fx の x, y に渡す用） */
export function fxAt(el: Element | null | undefined): FxOpts {
  if (!el) return {};
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

export { FxLayer, Banner, Combo, YakuReveal } from './components';
