import { describe, expect, it } from 'vitest';
import type { Deck, FamilyDef, GameConfig } from '../engine/types';
import { createGame, familyCount, usableFamilies } from '../engine/game';
import englishData from './english.json';

const families = englishData.families as FamilyDef[];
const kyodai = families.filter((f) => f.id.startsWith('京:'));
const others = families.filter((f) => !f.id.startsWith('京:'));

describe('京大タグの英単語の組', () => {
  it('組が 150 以上あり、各組 4〜8 語', () => {
    expect(kyodai.length).toBeGreaterThanOrEqual(150);
    for (const f of kyodai) {
      expect(f.members.length, f.id).toBeGreaterThanOrEqual(4);
      expect(f.members.length, f.id).toBeLessThanOrEqual(8);
    }
  });

  it('同じ組の中で face と answer が重ならない', () => {
    for (const f of kyodai) {
      expect(new Set(f.members.map((m) => m.face)).size, f.id).toBe(f.members.length);
      expect(new Set(f.members.map((m) => m.answer)).size, f.id).toBe(f.members.length);
    }
  });

  it('1 語は京大の組の 1 つにだけ入り、牌の形がそろっている', () => {
    const seen = new Map<string, string>();
    for (const f of kyodai) {
      expect(f.id).toBe(`京:${f.label}`);
      expect([...f.label].length, f.id).toBeGreaterThanOrEqual(2);
      expect([...f.label].length, f.id).toBeLessThanOrEqual(4);
      for (const m of f.members) {
        expect(seen.get(m.face), `${m.face}: ${seen.get(m.face)} / ${f.id}`).toBeUndefined();
        seen.set(m.face, f.id);
        expect(m.face.length, m.face).toBeLessThanOrEqual(18);
        expect(m.kind && m.answer, m.face).toBeTruthy();
        expect((m as { k?: number }).k, m.face).toBe(1);
      }
    }
  });

  it('名前が他の組と重ならず、related の行き先がある', () => {
    const labels = new Set(others.map((f) => f.label));
    const ids = new Set(families.map((f) => f.id));
    expect(ids.size).toBe(families.length);
    for (const f of kyodai) {
      expect(labels.has(f.label), f.label).toBe(false);
      for (const r of f.related ?? []) expect(ids.has(r), `${f.id} → ${r}`).toBe(true);
    }
  });

  it.each([2, 3, 4])('京大の組だけでも対局を作れる（面子 %i）', (melds) => {
    const deck: Deck = { id: 'english', name: '京大', prompt: 'この語の意味は？', families: kyodai };
    expect(usableFamilies(deck).length).toBeGreaterThanOrEqual(familyCount(melds));
    const cfg: GameConfig = {
      melds,
      rounds: 1,
      players: [0, 1, 2, 3].map((i) => ({ name: `p${i}`, isCpu: i > 0, skill: 0.7 })),
    };
    for (let seed = 1; seed <= 10; seed++) expect(() => createGame(deck, cfg, seed)).not.toThrow();
  });
});
