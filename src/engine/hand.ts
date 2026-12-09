import type { Tile } from './types';

/** 組ごとの枚数 */
export function famCounts(hand: number[], tiles: Tile[]): Map<number, number> {
  const m = new Map<number, number>();
  for (const id of hand) m.set(tiles[id].fam, (m.get(tiles[id].fam) ?? 0) + 1);
  return m;
}

/**
 * 面子 need 個と雀頭 1 個を作るのに、あと何枚足りないか。
 * 面子は同じ組の 3 枚、雀頭は同じ組の 2 枚。0 なら和了形、1 なら聴牌。
 */
export function distance(counts: Iterable<number>, need: number): number {
  const INF = 99;
  // best[m][p]: 面子 m 個・雀頭 p 個を取ったときの不足枚数の最小
  let best: number[][] = Array.from({ length: need + 1 }, () => [INF, INF]);
  best[0][0] = 0;
  for (const c of counts) {
    const next = best.map((row) => row.slice());
    for (let m = 0; m <= need; m++) {
      for (let p = 0; p <= 1; p++) {
        if (best[m][p] >= INF) continue;
        for (let t = 0; m + t <= need; t++) {
          for (let q = 0; p + q <= 1; q++) {
            if (t === 0 && q === 0) continue;
            const cost = Math.max(0, 3 * t + 2 * q - c);
            const v = best[m][p] + cost;
            if (v < next[m + t][p + q]) next[m + t][p + q] = v;
          }
        }
      }
    }
    best = next;
  }
  let ans = INF;
  for (let m = 0; m <= need; m++)
    for (let p = 0; p <= 1; p++) ans = Math.min(ans, best[m][p] + 3 * (need - m) + 2 * (1 - p));
  return ans;
}

export function handDistance(hand: number[], tiles: Tile[], need: number): number {
  return distance(famCounts(hand, tiles).values(), need);
}

/** 手牌（3×need+2 枚）が和了形か */
export function isComplete(hand: number[], tiles: Tile[], need: number): boolean {
  return hand.length === 3 * need + 2 && handDistance(hand, tiles, need) === 0;
}

/** 聴牌している手牌（3×need+1 枚）の待ちの組 */
export function waits(hand: number[], tiles: Tile[], need: number, famCount: number): number[] {
  const counts = famCounts(hand, tiles);
  const out: number[] = [];
  for (let f = 0; f < famCount; f++) {
    counts.set(f, (counts.get(f) ?? 0) + 1);
    if (distance(counts.values(), need) === 0) out.push(f);
    counts.set(f, counts.get(f)! - 1);
  }
  return out;
}
