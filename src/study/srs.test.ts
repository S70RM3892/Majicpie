import { describe, expect, it } from 'vitest';
import { chemistry } from '../data/chemistry';
import { english, englishHard } from '../data/decks';
import type { Deck } from '../engine/types';
import { blockedFams, FORMATS, indexDeck, isMeld, makeQuestion, mixFormat, type Format } from './questions';
import { INTERVALS, countDue, endOfDay, isDue, masteryOf, pickNext, planSession, review, scheduleSummary, type Cards } from './srs';

const NOW = new Date(2026, 11, 9, 12, 0, 0).getTime();
const MIN = 60_000;
const DAY = 24 * 60 * MIN;

function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) | 0;
    return (s >>> 0) / 4294967296;
  };
}

describe('段階の進み方', () => {
  it('正解で 1 段ずつ上がり、間隔が 0 分 / 10 分 / 1 日 / 3 日 / 7 日 / 21 日と伸びる', () => {
    let c = review(undefined, true, NOW);
    expect(c.s).toBe(1);
    expect(c.d - NOW).toBe(10 * MIN);
    const gaps = [10 * MIN];
    for (let i = 0; i < 5; i++) {
      c = review(c, true, NOW);
      gaps.push(c.d - NOW);
    }
    expect(gaps).toEqual([10 * MIN, DAY, 3 * DAY, 7 * DAY, 21 * DAY, 21 * DAY]);
    expect(c.s).toBe(5);
    expect(c.n).toBe(6);
  });

  it('誤答で段階 0 に戻り、すぐ期限になる', () => {
    let c = review(undefined, true, NOW);
    c = review(c, true, NOW);
    c = review(c, true, NOW);
    expect(c.s).toBe(3);
    c = review(c, false, NOW);
    expect(c.s).toBe(0);
    expect(c.d).toBe(NOW + INTERVALS[0]);
    expect(c.l).toBe(1);
    expect(isDue(c, NOW)).toBe(true);
  });

  it('初めての誤答は「戻った」回数に数えない', () => {
    expect(review(undefined, false, NOW).l).toBe(0);
  });
});

describe('期限の判定', () => {
  const cards: Cards = {
    a: { s: 1, d: NOW - 1, n: 1, l: 0 },
    b: { s: 2, d: NOW + 60 * MIN, n: 2, l: 0 },
    c: { s: 3, d: NOW + 2 * DAY, n: 3, l: 0 },
  };
  it('期限が過ぎた牌だけが今すぐの期限', () => {
    expect(isDue(cards.a, NOW)).toBe(true);
    expect(isDue(cards.b, NOW)).toBe(false);
    expect(isDue(undefined, NOW)).toBe(false);
  });
  it('今日の復習の数は、今日のうちに期限が来る牌（見ていない牌は数えない）', () => {
    expect(endOfDay(NOW)).toBeGreaterThan(NOW + 60 * MIN);
    expect(countDue(['a', 'b', 'c', 'x', 'a'], cards, NOW)).toBe(2);
  });
  it('習熟度は段階の平均（0〜1）', () => {
    expect(masteryOf(['a', 'b', 'c', 'x'], cards)).toBeCloseTo((1 + 2 + 3) / 20);
    expect(masteryOf([], cards)).toBe(0);
  });
  it('復習の予定を「いつ」ごとに数える', () => {
    expect(scheduleSummary(['a', 'b', 'c', 'x'], cards)).toEqual([
      { label: '10 分後', n: 1 },
      { label: '明日', n: 1 },
      { label: '3 日後', n: 1 },
    ]);
  });
});

describe('出題順', () => {
  const cards: Cards = {
    late: { s: 2, d: NOW - 5 * DAY, n: 4, l: 0 },
    due: { s: 1, d: NOW - MIN, n: 1, l: 0 },
    later: { s: 4, d: NOW + 5 * DAY, n: 4, l: 0 },
    soon: { s: 1, d: NOW + 5 * MIN, n: 1, l: 0 },
  };
  const faces = ['n1', 'soon', 'later', 'weak', 'due', 'n2', 'late'];
  it('期限が来た牌（古い順）→ 苦手 → 見ていない牌 → 期限が近い牌', () => {
    expect(planSession(faces, cards, new Set(['weak', 'due']), NOW, 10)).toEqual(['late', 'due', 'weak', 'n1', 'n2', 'soon', 'later']);
  });
  it('問題数で切る', () => {
    expect(planSession(faces, cards, new Set(['weak']), NOW, 3)).toEqual(['late', 'due', 'weak']);
  });
  it('「期限の分ぜんぶ」は今日の期限の牌だけ', () => {
    expect(planSession(faces, cards, new Set(['weak']), NOW, 0)).toEqual(['late', 'due', 'soon']);
  });
  it('間違えた牌は間を置いてから出し直し、新しい牌が尽きたら残りを出す', () => {
    let n = pickNext(['a', 'b'], [{ face: 'x', after: 3 }], 1)!;
    expect(n.face).toBe('a');
    n = pickNext(n.fresh, n.rest, 3)!;
    expect(n.face).toBe('x');
    expect(n.retry).toBe(true);
    n = pickNext(['b'], [{ face: 'y', after: 9 }], 4)!;
    expect(n.face).toBe('b');
    n = pickNext([], [{ face: 'y', after: 9 }], 5)!;
    expect(n.face).toBe('y');
    expect(pickNext([], [], 6)).toBeNull();
  });
});

describe('混合の出題の形', () => {
  it('5 問ごとに 5 種がそろう', () => {
    const rng = seeded(3);
    let bag: Format[] = [];
    const seen: Format[] = [];
    for (let i = 0; i < 10; i++) {
      const r = mixFormat(bag, i % 2 === 0, rng);
      bag = r.bag;
      seen.push(r.format);
    }
    expect(new Set(seen.slice(0, 5)).size).toBe(5);
    expect(new Set(seen.slice(5)).size).toBe(5);
  });
});

function checkDeck(deck: Deck, samples: number) {
  const ix = indexDeck(deck);
  const rng = seeded(7);
  const faces = [...ix.byFace.keys()];
  for (let k = 0; k < samples; k++) {
    const face = faces[Math.floor(rng() * faces.length)];
    const blocked = blockedFams(ix, [face]);
    const ownAnswers = new Set(ix.byFace.get(face)!.map((p) => p.def.answer));
    // 紛らわしい組の牌（正解の牌と同じ組・近い組に入っている牌）
    const confusable = new Set<string>();
    for (const id of blocked) for (const m of ix.fams.get(id)!.members) confusable.add(m.face);
    for (const format of FORMATS) {
      const q = makeQuestion(ix, face, format, rng)!;
      expect(q, `${deck.id} ${face} ${format}`).toBeTruthy();
      if (q.format === 'meaning' || q.format === 'reverse' || q.format === 'family') {
        expect(q.choices).toHaveLength(4);
        expect(new Set(q.choices).size).toBe(4);
        q.choices.forEach((c, i) => {
          if (i === q.correct) return;
          if (q.format === 'meaning') expect(ownAnswers.has(c), `${face}: ${c}`).toBe(false);
          if (q.format === 'reverse') expect(confusable.has(c), `${face}: ${c}`).toBe(false);
          if (q.format === 'family') expect([...blocked].some((id) => ix.fams.get(id)!.label === c), `${face}: ${c}`).toBe(false);
        });
        if (q.format === 'meaning') {
          // 誤答の答えの元の牌も、紛らわしい組に入っていない
          q.notes.forEach((f, i) => i !== q.correct && expect(confusable.has(f)).toBe(false));
          expect(q.choices[q.correct]).toBe(q.def.answer);
        }
        if (q.format === 'reverse') {
          expect(q.choices[q.correct]).toBe(face);
          q.notes.forEach((a, i) => i !== q.correct && expect(a).not.toBe(q.def.answer));
        }
      } else if (q.format === 'odd') {
        expect(q.pieces).toHaveLength(4);
        const group = q.pieces.filter((_, i) => i !== q.correct).map((p) => p.face);
        expect(group).toContain(face);
        expect(isMeld(ix, group)).toBe(true);
        // 仲間外れの牌を入れた 3 枚は、どれも面子にならない（答えが 1 つに決まる）
        for (let drop = 0; drop < 3; drop++) {
          const trio = [...group.filter((_, j) => j !== drop), q.pieces[q.correct].face];
          expect(isMeld(ix, trio), `${face} odd ${trio}`).toBe(false);
        }
      } else if (q.format === 'meld') {
        expect(q.pieces).toHaveLength(6);
        expect(q.correct).toHaveLength(3);
        const right = q.correct.map((i) => q.pieces[i].face);
        expect(right).toContain(face);
        expect(isMeld(ix, right)).toBe(true);
        // ほかの 3 枚の組み合わせは面子にならない
        let melds = 0;
        for (let a = 0; a < 6; a++) for (let b = a + 1; b < 6; b++) for (let c = b + 1; c < 6; c++) if (isMeld(ix, [q.pieces[a].face, q.pieces[b].face, q.pieces[c].face])) melds++;
        expect(melds, `${face} meld`).toBe(1);
      }
    }
  }
}

describe('問題と誤答の選択肢', () => {
  it('化学: 全部の牌で 5 種の問題がつくれ、紛らわしい選択肢が入らない', () => checkDeck(chemistry, 200));
  it('英単語: 紛らわしい選択肢が入らない', () => checkDeck(english, 300));
  it('英単語（B2 以上）', () => checkDeck(englishHard, 100));
  it('同じ答えの別の語は、意味 → 表の誤答に入らない', () => {
    const ix = indexDeck(english);
    const rng = seeded(11);
    for (let i = 0; i < 30; i++) {
      const q = makeQuestion(ix, 'lovingly', 'reverse', rng)!;
      expect(q.format === 'reverse' && q.choices.filter((_, j) => j !== q.correct)).not.toContain('affectionately');
    }
  });
  it('絞り込みの組があれば、その組の牌として出す', () => {
    const ix = indexDeck(english);
    const fams = (ix.byFace.get('affection') ?? []).map((p) => p.fam);
    expect(fams.length).toBeGreaterThan(1);
    for (const id of fams) {
      const q = makeQuestion(ix, 'affection', 'family', seeded(1), new Set([id]))!;
      expect(q.fam).toBe(id);
    }
  });
});
