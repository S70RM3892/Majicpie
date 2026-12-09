import { cpuAction } from './ai';
import { createGame, step } from './game';
import type { CpuStyle, Deck, GameConfig } from './types';

/** CPU 同士の模擬対局の集計（バランスの確認用） */
export interface SimStats {
  rounds: number;
  draws: number;
  totals: number[];
  yaku: Record<string, number>;
  tiers: number[];
  /** 性格ごと: 席の数・和了・平均順位の和・点の和 */
  styles: Record<string, { seats: number; seatRounds: number; wins: number; winPts: number; rankSum: number; scoreSum: number }>;
  /** 協力戦だけ: 対局数・成功数・組の得点の和・誤答の許しが尽きた流局 */
  coop?: { games: number; cleared: number; scoreSum: number; wiped: number };
}

function lcg(seed: number): () => number {
  const h = { rng: seed };
  return () => {
    h.rng = (Math.imul(h.rng, 1664525) + 1013904223) | 0;
    return (h.rng >>> 0) / 4294967296;
  };
}

export interface SimOptions {
  melds: number;
  /** 席ごとの性格（対局ごとに席をずらす） */
  styles: CpuStyle[];
  games: number;
  /** 1 対局の局数 */
  rounds?: number;
  seed?: number;
  skill?: number;
  shibari?: boolean;
  mode?: GameConfig['mode'];
  coopLives?: number;
}

/** CPU 同士で games 回対局して集計する */
export function simulate(deck: Deck, o: SimOptions): SimStats {
  const { melds, styles, games, rounds = 4, seed = 1, skill = 0.85, shibari = true, mode } = o;
  const st: SimStats = { rounds: 0, draws: 0, totals: [], yaku: {}, tiers: [0, 0, 0, 0], styles: {} };
  if (mode === 'coop') st.coop = { games: 0, cleared: 0, scoreSum: 0, wiped: 0 };
  for (let g = 0; g < games; g++) {
    const seats = styles.map((_, i) => styles[(i + g) % styles.length]);
    const cfg: GameConfig = { melds, rounds, shibari, players: seats.map((style, i) => ({ name: `P${i}`, isCpu: true, skill, style })) };
    if (mode) cfg.mode = mode;
    if (o.coopLives) cfg.coopLives = o.coopLives;
    const random = lcg(seed * 7919 + g * 104729);
    let s = createGame(deck, cfg, seed * 31 + g);
    let guard = 0;
    while (s.phase !== 'gameEnd') {
      if (++guard > 50000) throw new Error('終わらない');
      if (s.phase === 'roundEnd') {
        const r = s.result!;
        st.rounds++;
        if (r.type === 'draw') st.draws++;
        if (r.coop && r.coop.lives === 0) st.coop!.wiped++;
        else {
          st.totals.push(r.total);
          st.tiers[r.tier]++;
          const w = seats[r.winner!];
          st.styles[w] ??= { seats: 0, seatRounds: 0, wins: 0, winPts: 0, rankSum: 0, scoreSum: 0 };
          st.styles[w].wins++;
          st.styles[w].winPts += r.total;
          for (const y of r.yaku) {
            const name = y.name.replace(/ \d+$/, '').replace(/^.+一色$/, (m) => (m === '一色' ? m : '品詞一色'));
            st.yaku[name] = (st.yaku[name] ?? 0) + 1;
          }
        }
        s = step(s, { type: 'next' }, deck);
        continue;
      }
      s = step(s, cpuAction(s, random), deck);
    }
    if (s.team) {
      st.coop!.games++;
      st.coop!.scoreSum += s.team.score;
      if (s.team.score >= s.team.target) st.coop!.cleared++;
    }
    const scores = s.players.map((p) => p.score);
    seats.forEach((style, i) => {
      st.styles[style] ??= { seats: 0, seatRounds: 0, wins: 0, winPts: 0, rankSum: 0, scoreSum: 0 };
      const r = st.styles[style];
      r.seats++;
      r.seatRounds += rounds;
      // 同点は平均の順位
      const higher = scores.filter((x) => x > scores[i]).length;
      const same = scores.filter((x) => x === scores[i]).length;
      r.rankSum += higher + (same + 1) / 2;
      r.scoreSum += scores[i];
    });
  }
  return st;
}

export function summarize(st: SimStats): string {
  const t = st.totals.slice().sort((a, b) => a - b);
  const wins = t.length;
  const avg = wins ? t.reduce((a, b) => a + b, 0) / wins : 0;
  const lines = [
    `局 ${st.rounds} 流局率 ${((st.draws / st.rounds) * 100).toFixed(1)}% 和了 ${wins}` +
      ` 平均 ${avg.toFixed(0)} 中央値 ${t[Math.floor(wins / 2)] ?? 0} 最大 ${t[wins - 1] ?? 0}` +
      ` 2000 未満 ${((t.filter((x) => x < 2000).length / Math.max(1, wins)) * 100).toFixed(1)}%` +
      ` tier ${st.tiers.join('/')}`,
  ];
  if (st.coop)
    lines.push(
      `  協力戦: 成功 ${st.coop.cleared}/${st.coop.games} 組の得点の平均 ${(st.coop.scoreSum / Math.max(1, st.coop.games)).toFixed(0)}` +
        ` 許しが尽きた局 ${((st.coop.wiped / Math.max(1, st.rounds)) * 100).toFixed(1)}%`,
    );
  for (const [k, o] of Object.entries(st.styles))
    lines.push(
      `  ${k}: 和了率 ${((o.wins / Math.max(1, o.seatRounds)) * 100).toFixed(1)}%` +
        ` 和了平均 ${(o.winPts / Math.max(1, o.wins)).toFixed(0)} 平均順位 ${(o.rankSum / Math.max(1, o.seats)).toFixed(2)} 平均点 ${(o.scoreSum / Math.max(1, o.seats)).toFixed(0)}`,
    );
  return lines.join('\n');
}
