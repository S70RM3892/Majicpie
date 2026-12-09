import { describe, it } from 'vitest';
import { decks } from '../data/decks';
import { simulate, summarize } from './sim';

// 性格の釣り合いの集計: SIM_E=300 npx vitest run src/engine/zz_sim --silent=false（既定では動かさない）
const env = ((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {}) as Record<string, string | undefined>;
const GAMES = Number(env.SIM_E ?? 0);
describe.skipIf(!GAMES)('性格の釣り合い（gachi/roman/zako/gachi）', () => {
  it.each([2, 3, 4])('面子 %i', (melds) => {
    const st = simulate(decks.english, { melds, styles: ['gachi', 'roman', 'zako', 'gachi'], games: Math.ceil(GAMES / 4), seed: 11 + melds });
    const g = st.styles.gachi;
    const r = st.styles.roman;
    const rate = (o: typeof g) => o.wins / o.seatRounds;
    const avg = (o: typeof g) => o.winPts / Math.max(1, o.wins);
    console.log(`melds=${melds}\n${summarize(st)}\n  roman/gachi 和了率比 ${(rate(r) / rate(g)).toFixed(2)} 和了点比 ${(avg(r) / avg(g)).toFixed(2)}`);
  }, 900000);
});
