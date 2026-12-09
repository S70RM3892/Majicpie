import { describe, expect, it } from 'vitest';
import { createGame, familyCount, usableFamilies } from '../engine/game';
import type { Deck, GameConfig } from '../engine/types';
import { chemistry } from './chemistry';
import { kobun } from './kobun';
import { math } from './math';
import { physics } from './physics';

const MIN_MEMBERS = 4;
const MAX_MELDS = 4;

/** 牌の表の見た目の幅（全角 1、半角 0.5、結合文字 0） */
function width(s: string): number {
  let w = 0;
  for (const ch of s) {
    if (/\p{M}/u.test(ch)) continue;
    w += ch.charCodeAt(0) < 0x80 ? 0.5 : 1;
  }
  return w;
}

/** related でつながった組をまとめた数。局はつながりごとに少なくとも 1 組ずつ選べる */
function components(deck: Deck): number {
  const fams = usableFamilies(deck);
  const ids = new Set(fams.map((f) => f.id));
  const parent = new Map(fams.map((f) => [f.id, f.id]));
  const find = (x: string): string => (parent.get(x) === x ? x : find(parent.get(x)!));
  for (const f of fams) for (const r of f.related ?? []) if (ids.has(r)) parent.set(find(f.id), find(r));
  return new Set(fams.map((f) => find(f.id))).size;
}

function cfg(melds: number, n: number): GameConfig {
  return {
    melds,
    rounds: 1,
    players: Array.from({ length: n }, (_, i) => ({ name: `P${i}`, isCpu: i > 0, skill: 0.8 })),
  };
}

const cases: [string, Deck, number][] = [
  // [名前, デッキ, 牌の表の幅の上限]
  ['化学', chemistry, 16],
  ['古文単語', kobun, 11],
  ['数学の公式', math, 11],
  ['物理の公式', physics, 11],
];

describe.each(cases)('%s', (_name, deck, maxWidth) => {
  it('4 牌以上の組が 32 以上', () => {
    expect(usableFamilies(deck).length).toBeGreaterThanOrEqual(32);
  });

  it('組の id が重ならず、related は双方向で実在する', () => {
    const ids = deck.families.map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const f of deck.families)
      for (const r of f.related ?? []) {
        const g = deck.families.find((x) => x.id === r);
        expect(g, `${f.id} → ${r}`).toBeDefined();
        expect(g!.related, `${f.id} ↔ ${r}`).toContain(f.id);
      }
  });

  it('牌の表はデッキ全体で重ならず、空でなく、牌に収まる長さ', () => {
    const faces = deck.families.flatMap((f) => f.members.map((m) => m.face));
    const dup = faces.filter((x, i) => faces.indexOf(x) !== i);
    expect(dup).toEqual([]);
    for (const f of faces) {
      expect(f.trim().length, f).toBeGreaterThan(0);
      expect(width(f), f).toBeLessThanOrEqual(maxWidth);
    }
  });

  it('組の中で face と answer が重ならない', () => {
    for (const f of deck.families) {
      const answers = f.members.map((m) => m.answer);
      expect(new Set(answers).size, f.id).toBe(answers.length);
      for (const m of f.members) expect(m.answer.trim().length, m.face).toBeGreaterThan(0);
    }
  });

  it('同じ kind の中で answer が重ならず、kind ごとに 8 個以上ある', () => {
    const byKind = new Map<string, Map<string, string>>();
    for (const f of deck.families)
      for (const m of f.members) {
        const seen = byKind.get(m.kind) ?? new Map<string, string>();
        expect(seen.get(m.answer), `${m.kind}: ${m.face} と ${seen.get(m.answer)} が「${m.answer}」`).toBeUndefined();
        seen.set(m.answer, m.face);
        byKind.set(m.kind, seen);
      }
    for (const [kind, answers] of byKind) expect(answers.size, kind).toBeGreaterThanOrEqual(8);
  });

  it('related を避けても 1 局ぶんの組が必ず選べる', () => {
    expect(components(deck)).toBeGreaterThanOrEqual(familyCount(MAX_MELDS));
  });

  it.each([2, 3, 4])('usableFamilies を通して createGame が作れる（%i 人）', (n) => {
    const usable: Deck = { ...deck, families: usableFamilies(deck) };
    for (const melds of [2, 3, 4])
      for (let seed = 1; seed <= 40; seed++) {
        const s = createGame(usable, cfg(melds, n), seed * 7919 + melds);
        expect(s.ctx.families.length).toBe(familyCount(melds));
        expect(s.players.every((p) => p.hand.length === 3 * melds + 1 || p.hand.length === 3 * melds + 2)).toBe(true);
        const quiz = s.quiz!;
        expect(quiz.choices).toHaveLength(4);
        expect(new Set(quiz.choices).size).toBe(4);
        expect(quiz.choices[quiz.correct]).toBe(s.ctx.tiles[quiz.tile].def.answer);
      }
  });
});
