import { it } from 'vitest';
import { decks } from '../data/decks';
import { cpuAction, ROMAN_BY_MELDS } from './ai';
import { createGame, step } from './game';
import type { CpuStyle, GameConfig } from './types';
const env = (globalThis as any).process.env;
it('tmp', () => {
  const melds = Number(env.N ?? 2);
  Object.assign(ROMAN_BY_MELDS[melds], JSON.parse(env.P ?? '{}'));
  const styles: CpuStyle[] = ['gachi', 'roman', 'zako', 'gachi'];
  const agg: Record<string, { n: number; y: Record<string, number>; tot: number[] }> = {};
  for (let g = 0; g < 150; g++) {
    const seats = styles.map((_, i) => styles[(i + g) % 4]);
    const cfg: GameConfig = { melds, rounds: 4, players: seats.map((style, i) => ({ name: `P${i}`, isCpu: true, skill: 0.85, style })) };
    let h = g * 7 + 1;
    const random = () => ((h = (Math.imul(h, 1664525) + 1013904223) | 0) >>> 0) / 4294967296;
    let s = createGame(decks.english, cfg, g + 100);
    while (s.phase !== 'gameEnd') {
      if (s.phase === 'roundEnd') {
        const r = s.result!;
        if (r.winner !== undefined) {
          const a = (agg[seats[r.winner]] ??= { n: 0, y: {}, tot: [] });
          a.n++; a.tot.push(r.total);
          for (const y of r.yaku) { const k = y.name.replace(/ \d+$/, ''); a.y[k] = (a.y[k] ?? 0) + 1; }
        }
        s = step(s, { type: 'next' }, decks.english);
        continue;
      }
      s = step(s, cpuAction(s, random), decks.english);
    }
  }
  for (const [k, a] of Object.entries(agg)) {
    a.tot.sort((x, y) => x - y);
    const q = (p: number) => a.tot[Math.floor(p * (a.n - 1))];
    console.log(k, a.n, 'avg', Math.round(a.tot.reduce((x, y) => x + y, 0) / a.n), 'q', q(0.1), q(0.25), q(0.5), q(0.75), q(0.9), q(1));
    console.log(Object.entries(a.y).sort((x, y) => y[1] - x[1]).map(([n, v]) => `${n}:${Math.round((v / a.n) * 100)}`).join(' '));
  }
}, 900000);
