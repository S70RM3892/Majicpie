import { describe, expect, it } from 'vitest';
import { decks } from '../data/decks';
import { cpuAction } from './ai';
import { createGame, step, tableSpec, turnLimit } from './game';
import type { CpuStyle, GameConfig } from './types';

const STYLES: CpuStyle[] = ['gachi', 'roman', 'zako', 'gachi', 'roman', 'zako', 'gachi', 'roman'];
const cfgOf = (n: number, melds: number, rounds = 1): GameConfig => ({ melds, rounds, players: STYLES.slice(0, n).map((style, i) => ({ name: `P${i}`, isCpu: true, skill: 0.8, style })) });

describe('大卓（5〜8 人）', () => {
  it('4 人までは今までどおり。大卓は同じ牌が 3 枚、組の少ないデッキはさらに増やす', () => {
    expect(tableSpec(decks.english, 3, 4)).toEqual({ families: 18, copies: 2 });
    expect(tableSpec(decks.english, 3, 8)).toEqual({ families: 24, copies: 3 });
    expect(tableSpec(decks.english, 3, 5)).toEqual({ families: 15, copies: 3 });
    for (const deck of Object.values(decks))
      for (let n = 5; n <= 8; n++)
        for (const melds of [2, 3, 4]) {
          const t = tableSpec(deck, melds, n);
          expect(t.families * 4 * t.copies).toBeGreaterThanOrEqual(((6 + 4 * melds) * 8 * n) / 4);
        }
  });
  it('どのデッキ・人数・面子数でも、配牌と山に牌が足りる', () => {
    for (const deck of Object.values(decks))
      for (let n = 5; n <= 8; n++)
        for (const melds of [2, 3, 4]) {
          const s = createGame(deck, cfgOf(n, melds), 7 + n);
          expect(s.players.every((p) => p.hand.length >= 3 * melds + 1)).toBe(true);
          expect(s.wall.length).toBeGreaterThanOrEqual(n * turnLimit(melds) - 1);
        }
  });
  it('9 人は断る', () => {
    expect(() => createGame(decks.english, { melds: 2, rounds: 1, players: [...STYLES, 'zako' as CpuStyle].map((style, i) => ({ name: `P${i}`, isCpu: true, skill: 0.8, style })) }, 1)).toThrow();
  });
  it('CPU 同士で最後まで打てて、点の合計が保たれる。1 人の手番が十分に回る', () => {
    for (const deck of [decks.english, decks.physics])
      for (const n of [4, 5, 6, 8])
        for (const melds of [2, 3]) {
          let rounds = 0, draws = 0, turns = 0;
          for (let g = 0; g < 4; g++) {
            let k = g * 97 + n;
            const random = () => ((k = (Math.imul(k, 1664525) + 1013904223) | 0) >>> 0) / 4294967296;
            let s = createGame(deck, cfgOf(n, melds, 2), g * 13 + n);
            for (let guard = 0; s.phase !== 'gameEnd'; guard++) {
              if (guard > 50000) throw new Error('終わらない');
              if (s.phase === 'roundEnd') {
                rounds++;
                if (s.result!.type === 'draw') draws++;
                turns += s.players.reduce((a, p) => a + p.turns, 0) / n;
                s = step(s, { type: 'next' }, deck);
              } else s = step(s, cpuAction(s, random), deck);
            }
            expect(s.players.reduce((a, p) => a + p.score, 0) + s.pot).toBe(25000 * n);
          }
          console.log(`${deck.id} ${n} 人・${melds} 面子: 流局 ${draws}/${rounds}, 1 人あたり ${(turns / rounds).toFixed(1)} 巡`);
          if (n > 4) expect(turns / rounds).toBeGreaterThan(2);
        }
  }, 60000);
});
