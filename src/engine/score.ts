import type { Player, Yaku } from './types';

export const RIICHI_BONUS = 1000;
/** リーチの宣言で場に出す点 */
export const RIICHI_COST = 1000;

/** 和了の役と点数 */
export function scoreWin(player: Player, type: 'tsumo' | 'ron', melds: number): { yaku: Yaku[]; total: number } {
  const yaku: Yaku[] = [{ name: '和了', pts: 1000 }];
  if (type === 'tsumo') yaku.push({ name: 'ツモ', pts: 500 });
  if (player.melds.length === 0) yaku.push({ name: '門前', pts: 1000 });
  if (player.misses === 0) yaku.push({ name: '全問正解', pts: 500 });
  if (player.riichi != null) {
    yaku.push({ name: 'リーチ', pts: RIICHI_BONUS });
    // 一発: リーチしてから、次の自分のツモまでに和了
    if (player.turns <= player.riichi + (type === 'tsumo' ? 1 : 0)) yaku.push({ name: '一発', pts: 500 });
  }
  if (player.turns <= 1 + 2 * melds) yaku.push({ name: '速攻', pts: 500 });
  return { yaku, total: yaku.reduce((a, y) => a + y.pts, 0) };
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
