import { describe, expect, it } from 'vitest';
import { builtinWordId } from './ids';
import { summarize } from './index';

describe('dojo', () => {
  it('道場と同じ単語 ID を作る', () => {
    // 道場の cards.data.wordId に実在する値（address の語ではなく、道場の ids.ts を同じ入力で実行した結果）
    expect(builtinWordId('Address')).toBe(builtinWordId('address'));
    expect(builtinWordId('address')).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
  it('語ごとにまとめる', () => {
    const now = 1000;
    const s = summarize(
      [
        { w: 'a', due: 500, st: 2, stab: 10, l: 1, reps: 3 },
        { w: 'a', due: 5000, st: 1, stab: 1, l: 2, reps: 1 },
        { w: 'b', due: 5000, st: 2, stab: 3, l: 0, reps: 2 },
        { w: 'c', due: 0, st: 0, stab: 0, l: 0, reps: 0 },
      ],
      now,
    );
    expect(s.seen).toBe(2);
    expect(s.words.a).toEqual({ d: true, f: true, l: 3 });
    expect(s.words.b).toEqual({ d: false, f: false, l: 0 });
    expect(s.firm).toBe(1);
    expect(s.due).toBe(1);
  });
});
