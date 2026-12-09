// 演出と効果音の接続口。この export の名前と型は変えないこと（Game.tsx などが使う）。
// 中身は fx 担当が実装する。今は何もしない空実装。
import type { ReactElement } from 'react';
import type { RoundResult } from '../engine/types';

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
  /** 0〜1。強さ（粒の数・揺れの大きさ） */
  power?: number;
  /** combo の数など、演出に出す文字 */
  text?: string;
}

/** 粒・閃光・画面の揺れ・効果音・振動をまとめて出す。設定（演出の量・音量・振動）は中で読む。 */
export function fx(name: FxName, opts?: FxOpts): void {
  void name;
  void opts;
}

/** 画面全体に重ねる描画層。App の一番外側に 1 つだけ置く。 */
export function FxLayer(): ReactElement | null {
  return null;
}

/** 画面の中央に短く出る帯（リーチ・ポン・聴牌・フィーバーなど）。key を変えると出し直す。 */
export function Banner(props: { kind: 'riichi' | 'pon' | 'tenpai' | 'fever' | 'ron' | 'tsumo' | 'info'; text: string; sub?: string; color?: string }): ReactElement | null {
  void props;
  return null;
}

/** 連続正解の表示。n が 2 以上のときだけ出る。 */
export function Combo(props: { n: number }): ReactElement | null {
  void props;
  return null;
}

/** 役を 1 つずつ叩きつけて見せ、最後に合計を数え上げる。結果の札の中に置く。 */
export function YakuReveal(props: { result: RoundResult; onDone?: () => void }): ReactElement | null {
  void props;
  return null;
}
