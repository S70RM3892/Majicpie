import { it } from 'vitest';
import { decks } from '../data/decks';
import { simulate, summarize } from './sim';
it('tmp', () => {
  for (const melds of [2, 4]) for (const styles of [['roman','roman','roman','roman'],['gachi','gachi','gachi','gachi']] as const) {
    const st = simulate(decks.english, { melds, styles: [...styles], games: 100, seed: 3 });
    console.log(melds, styles[0], summarize(st).split('\n')[0]);
    const n = st.totals.length;
    console.log(Object.entries(st.yaku).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}:${(v / n * 100).toFixed(0)}`).join(' '));
  }
}, 900000);
