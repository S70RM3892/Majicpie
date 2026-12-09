import { it } from 'vitest';
import { decks } from '../data/decks';
import { simulate, summarize } from './sim';
import type { CpuStyle } from './types';
const G = Number(process.env.SIM_GAMES ?? 20);
const combos: CpuStyle[][] = (process.env.SIM_COMBOS ?? 'gachi.gachi.gachi.gachi,roman.roman.roman.roman,zako.zako.zako.zako,gachi.roman.zako.gachi').split(',').map(x => x.split('.') as CpuStyle[]);
it('sim', () => {
  for (const deck of (process.env.SIM_DECK ?? 'english').split(','))
  for (const m of (process.env.SIM_MELDS ?? '2,3,4').split(',').map(Number)) for (const c of combos) {
    const st = simulate((decks as any)[deck], m, c, G);
    process.stdout.write(`== ${deck} melds=${m} ${c.join(',')}\n${summarize(st)}\n`);
    if (process.env.SIM_YAKU) process.stdout.write(JSON.stringify(Object.entries(st.yaku).sort((a,b)=>b[1]-a[1]))+'\n');
  }
}, 600000);
