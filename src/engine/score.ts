import type { GameState, Yaku } from './types';
import { evaluate, maxTier, yakuTotal } from './yaku';

/** リーチの役の点（yaku.ts の「リーチ」と同じ） */
export const RIICHI_BONUS = 1000;
/** リーチの宣言で場に出す点 */
export const RIICHI_COST = 1000;

/** 和了の役と点数。ura は和了の時に引いた裏ドラの組（リーチの和了だけ数える）。 */
export function scoreWin(
  s: GameState,
  winner: number,
  type: 'tsumo' | 'ron',
  winTile: number,
  ura?: number,
): { yaku: Yaku[]; total: number; tier: number; uraDora?: number } {
  const riichi = s.players[winner].riichi != null;
  const yaku = evaluate(s, winner, type, winTile, { ura: true, uraFam: ura });
  return { yaku, total: yakuTotal(yaku), tier: maxTier(yaku), uraDora: riichi ? ura : undefined };
}

/** 点数の移動。ロンは放銃者が全額、ツモは他の全員で等分（100 点単位に切り上げ）。 */
export function payments(n: number, winner: number, total: number, from?: number): number[] {
  const deltas = new Array<number>(n).fill(0);
  if (from !== undefined) {
    deltas[from] = -total;
    deltas[winner] = total;
    return deltas;
  }
  const each = Math.ceil(total / (n - 1) / 100) * 100;
  for (let i = 0; i < n; i++) deltas[i] = i === winner ? each * (n - 1) : -each;
  return deltas;
}
