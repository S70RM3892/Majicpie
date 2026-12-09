import { describe, it } from 'vitest';
import { decks } from '../data/decks';
import { ROMAN_BY_MELDS } from './ai';
import { simulate, summarize } from './sim';

// 性格の釣り合いの集計: SIM_E=300 npx vitest run src/engine/zz_sim --silent=false（既定では動かさない）
// SIM_E は 1 つの N あたりの局数（4 局の対局を SIM_E/4 回）。SIM_ROMAN='{"2":{"skip":0.8}}' で調整を試せる
const env = ((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {}) as Record<string, string | undefined>;
const GAMES = Number(env.SIM_E ?? 0);
const only = env.SIM_N ? env.SIM_N.split(',').map(Number) : [2, 3, 4];
describe.skipIf(!GAMES)('性格の釣り合い（gachi/roman/zako/gachi）', () => {
  const over = JSON.parse(env.SIM_ROMAN ?? '{}') as Record<string, object>;
  for (const [k, v] of Object.entries(over)) Object.assign(ROMAN_BY_MELDS[Number(k)], v);
  it.each(only)('面子 %i', (melds) => {
    const st = simulate(decks.english, { melds, styles: ['gachi', 'roman', 'zako', 'gachi'], games: Math.ceil(GAMES / 4), seed: Number(env.SIM_SEED ?? 11) + melds });
    const g = st.styles.gachi;
    const r = st.styles.roman;
    const rate = (o: typeof g): number => o.wins / o.seatRounds;
    const avg = (o: typeof g): number => o.winPts / Math.max(1, o.wins);
    console.log(
      `melds=${melds} ${JSON.stringify(ROMAN_BY_MELDS[melds])}\n${summarize(st)}\n  roman/gachi 和了率比 ${(rate(r) / rate(g)).toFixed(2)} 和了点比 ${(avg(r) / avg(g)).toFixed(2)}`,
    );
  }, 900000);
});

describe.skipIf(!GAMES)('協力戦（4 局）', () => {
  it.each(only)('面子 %i', (melds) => {
    const lives = Number(env.SIM_LIVES ?? 5);
    for (const [skill, styles] of [
      [0.85, ['gachi', 'roman', 'zako', 'gachi']],
      [0.85, ['gachi', 'gachi', 'gachi', 'gachi']],
      [0.95, ['gachi', 'gachi', 'gachi', 'gachi']],
    ] as const) {
      const st = simulate(decks.english, { melds, styles: [...styles], games: Math.ceil(GAMES / 4), seed: 5 + melds, skill, mode: 'coop', coopLives: lives });
      console.log(`coop melds=${melds} skill=${skill} ${styles.join(',')} lives=${lives}\n${summarize(st)}`);
    }
  }, 900000);
});
