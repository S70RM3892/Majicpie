import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Deck } from '../engine/types';

// node には localStorage が無いので、メモリの代わりを置く（import より先に）
const { rewards } = vi.hoisted(() => {
  const mem = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, String(v)),
    removeItem: (k: string) => void mem.delete(k),
    clear: () => mem.clear(),
  };
  return { rewards: [] as { t: string; [k: string]: unknown }[] };
});
vi.mock('../meta', () => ({
  reward: (ev: { t: string }) => {
    rewards.push(ev);
    return { coins: 0, xp: 0, levelUp: null, achievements: [] };
  },
}));

import { recOf } from '../stats';
import { answerCard, dueFacesOf, exportStudy, importStudy, mergeCard, progressOf, todayMisses } from './progress';
import { indexDeck, judgeTyped, makeQuestion, spellHint } from './questions';
import { grade } from './srs';
import { cardsOf, saveCard } from './store';

const NOW = new Date(2026, 11, 9, 12, 0, 0).getTime();
const MIN = 60_000;
const DAY = 24 * 60 * MIN;

let n = 0;
/** テストごとに別のデッキ id を使い、記録が混ざらないようにする */
function freshId(): string {
  return `t${++n}`;
}

function deckOf(id: string): Deck {
  const fam = (fid: string, words: [string, string][]) => ({ id: fid, label: fid, members: words.map(([face, answer]) => ({ face, kind: 'n', answer })) });
  return {
    id,
    name: 'テスト',
    prompt: 'この語の意味は？',
    typed: true,
    families: [
      fam('a', [
        ['abandon', '捨てる'],
        ['desert', '見捨てる'],
        ['forsake', '見放す'],
        ['quit', 'やめる'],
      ]),
      fam('b', [
        ['vague', '曖昧な'],
        ['obscure', '不明瞭な'],
        ['ambiguous', '両義的な'],
        ['look forward to', '楽しみに待つ'],
      ]),
    ],
  };
}

beforeEach(() => {
  rewards.length = 0;
});

describe('採点（grade）', () => {
  it('期限前の牌に正解しても段階も期限も変わらない', () => {
    const c = grade(undefined, true, NOW).card;
    expect(c.s).toBe(1);
    const g = grade(c, true, NOW + MIN);
    expect(g.to).toBe(1);
    expect(g.card.d).toBe(c.d);
    expect(g.card.n).toBe(2);
    expect(g.paid).toBe(false);
    expect(g.wasDue).toBe(false);
  });

  it('期限が来た牌に正解すると上がる。誤答はいつでも段階 0', () => {
    let c = grade(undefined, true, NOW).card;
    const g = grade(c, true, NOW + 10 * MIN);
    expect(g.wasDue).toBe(true);
    expect(g.to).toBe(2);
    c = grade(g.card, false, NOW + 11 * MIN).card;
    expect(c.s).toBe(0);
    expect(c.m).toBe(2);
  });

  it('誤答 → すぐ正解の繰り返しでは段階のごほうびが出ない', () => {
    let c = grade(undefined, true, NOW).card;
    c = grade(c, true, NOW + 10 * MIN).card; // 段階 2（最高）
    c = grade(c, false, NOW + 11 * MIN).card;
    const g1 = grade(c, true, NOW + 11 * MIN);
    expect(g1.to).toBe(1);
    expect(g1.paid).toBe(false);
    expect(g1.reviewed).toBe(false);
    const g2 = grade(g1.card, true, NOW + 21 * MIN);
    expect(g2.to).toBe(2);
    expect(g2.paid).toBe(false);
    // 1 日あけて思い出せたら、最高段階を超えなくても払う
    const g3 = grade({ ...g2.card, s: 2, m: 5 }, true, g2.card.d + DAY);
    expect(g3.to).toBe(3);
    expect(g3.paid).toBe(true);
  });
});

describe('answerCard', () => {
  it('新しい牌の正解で stage を払い、期限前の正解では何も払わない', () => {
    const id = freshId();
    const r1 = answerCard(id, 'abandon', true, 'drill', NOW);
    expect(r1).toEqual({ from: 0, to: 1, wasDue: false });
    expect(rewards).toEqual([{ t: 'stage', deckId: id, face: 'abandon', from: 0, to: 1 }]);
    rewards.length = 0;
    const r2 = answerCard(id, 'abandon', true, 'drill', NOW + MIN);
    expect(r2).toEqual({ from: 1, to: 1, wasDue: false });
    expect(rewards).toEqual([]);
    expect(recOf(id, 'abandon')).toEqual({ ok: 2, ng: 0 });
  });

  it('期限の来た牌を解くと review を払う（正誤を問わない）', () => {
    const id = freshId();
    answerCard(id, 'vague', true, 'drill', NOW);
    rewards.length = 0;
    const r = answerCard(id, 'vague', false, 'game', NOW + 10 * MIN);
    expect(r).toEqual({ from: 1, to: 0, wasDue: true });
    expect(rewards).toEqual([{ t: 'review' }]);
  });

  it('今日まちがえた牌を覚え、日付が変わると空になる', () => {
    const id = freshId();
    answerCard(id, 'quit', false, 'game', NOW);
    answerCard(id, 'desert', false, 'drill', NOW);
    answerCard(id, 'quit', false, 'drill', NOW);
    expect(todayMisses(id, NOW)).toEqual(['quit', 'desert']);
    expect(todayMisses(id, NOW + DAY)).toEqual([]);
  });
});

describe('綴り', () => {
  it('大文字小文字と前後の空白は無視し、1 文字違いは惜しい', () => {
    expect(judgeTyped('  Abandon ', ['abandon'])).toBe('ok');
    expect(judgeTyped('look  forward to', ['look forward to'])).toBe('ok');
    expect(judgeTyped('abandn', ['abandon'])).toBe('near');
    expect(judgeTyped('abandonn', ['abandon'])).toBe('near');
    expect(judgeTyped('abendon', ['abandon'])).toBe('near');
    expect(judgeTyped('abadnon', ['abandon'])).toBe('near');
    expect(judgeTyped('abndn', ['abandon'])).toBe('ng');
    expect(judgeTyped('', ['abandon'])).toBe('ng');
  });

  it('頭文字と文字数を見せる', () => {
    expect(spellHint('vague')).toBe('v _ _ _ _（5 文字）');
    expect(spellHint('look forward to')).toBe('l _ _ _   _ _ _ _ _ _ _   _ _（13 文字）');
  });

  it('typed のデッキでだけ綴りの問題になる', () => {
    const deck = deckOf(freshId());
    const q = makeQuestion(indexDeck(deck), 'obscure', 'type', Math.random);
    expect(q?.format).toBe('type');
    if (q?.format === 'type') {
      expect(q.prompt).toBe('不明瞭な');
      expect(q.accept).toEqual(['obscure']);
    }
    const plain = makeQuestion(indexDeck({ ...deck, typed: false }), 'obscure', 'type', Math.random);
    expect(plain?.format).not.toBe('type');
  });

  it('綴りの正解は 1 日に 1 牌 1 回だけ数える', () => {
    const deck = deckOf(freshId());
    const before = progressOf([deck]).typedOk;
    answerCard(deck.id, 'abandon', true, 'typed', NOW);
    answerCard(deck.id, 'abandon', true, 'typed', NOW);
    answerCard(deck.id, 'desert', false, 'typed', NOW);
    expect(progressOf([deck]).typedOk).toBe(before + 1);
  });
});

describe('progress と期限', () => {
  it('段階ごとの数・段階 4 以上の組・苦手の克服を数える', () => {
    const deck = deckOf(freshId());
    const far = NOW - 30 * DAY;
    for (const m of deck.families[0].members) saveCard(deck.id, m.face, { s: 4, d: NOW + DAY, n: 4, l: 0 });
    saveCard(deck.id, 'vague', { s: 2, d: far, n: 3, l: 1 });
    const p0 = progressOf([deck]);
    expect(p0.byDeck[deck.id]).toEqual([0, 0, 1, 0, 4, 0]);
    expect(p0.familiesAt4[deck.id]).toBe(1);
    // 対局で間違えたことのある牌が、期限に正解して段階 3 になった
    answerCard(deck.id, 'obscure', false, 'game', NOW);
    saveCard(deck.id, 'obscure', { s: 2, d: far, n: 5, l: 1 });
    const before = p0.weakCleared;
    const r = answerCard(deck.id, 'obscure', true, 'drill', NOW);
    expect(r.to).toBe(3);
    const p1 = progressOf([deck]);
    expect(p1.weakCleared).toBe(before + 1);
    expect(p1.reviews).toBe(p0.reviews + 1);
  });

  it('dueFaces は今日のうちに期限が来る牌を早い順に', () => {
    const deck = deckOf(freshId());
    saveCard(deck.id, 'quit', { s: 1, d: NOW + 60 * MIN, n: 1, l: 0 });
    saveCard(deck.id, 'vague', { s: 2, d: NOW - DAY, n: 2, l: 0 });
    saveCard(deck.id, 'desert', { s: 3, d: NOW + 2 * DAY, n: 3, l: 0 });
    expect(dueFacesOf(deck, NOW)).toEqual(['vague', 'quit']);
  });
});

describe('同期（exportStudy / importStudy）', () => {
  it('牌は出題回数の多い方、stats は ok / ng それぞれ大きい方を採る', () => {
    const id = freshId();
    saveCard(id, 'abandon', { s: 1, d: NOW, n: 2, l: 0 });
    saveCard(id, 'vague', { s: 5, d: NOW + 9 * DAY, n: 9, l: 0 });
    answerCard(id, 'quit', true, 'drill', NOW);
    answerCard(id, 'quit', true, 'drill', NOW + MIN);
    const other = {
      v: 2,
      srs: { [id]: { abandon: { s: 4, d: NOW + 7 * DAY, n: 6, l: 1 }, vague: { s: 0, d: NOW, n: 3, l: 2 }, bad: { s: 'x' } } },
      stats: { [id]: { quit: { ok: 1, ng: 4 } } },
      tally: { typedOk: 999, reviews: 0, cleared: {}, day: 'old', misses: { [id]: ['desert'] }, typedToday: {} },
    };
    importStudy(JSON.stringify(other));
    const cards = cardsOf(id);
    expect(cards.abandon.s).toBe(4);
    expect(cards.vague.s).toBe(5);
    expect(cards.bad).toBeUndefined();
    expect(recOf(id, 'quit')).toEqual({ ok: 2, ng: 4 });
    expect(progressOf([]).typedOk).toBe(999);
    // 別の日の誤答は今日に入れない
    expect(todayMisses(id)).toEqual([]);
    // 自分の書き出しを読み込んでも変わらない（最高段階 m が補われるだけ）
    importStudy(exportStudy());
    const dump = exportStudy();
    importStudy(dump);
    expect(exportStudy()).toBe(dump);
    importStudy('not json');
    expect(exportStudy()).toBe(dump);
  });

  it('mergeCard は最高段階を両方から引き継ぐ', () => {
    const c = mergeCard({ s: 0, d: NOW, n: 9, l: 3, m: 5 }, { s: 3, d: NOW, n: 4, l: 0 });
    expect(c).toEqual({ s: 0, d: NOW, n: 9, l: 3, m: 5 });
  });
});
