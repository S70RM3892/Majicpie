import { describe, expect, it } from 'vitest';
import { decks } from '../data/decks';
import { cpuAction } from './ai';
import { createGame, familyCount, pendingPlayer, step, usableFamilies } from './game';
import { distance } from './hand';
import { payments } from './score';
import type { Deck, GameConfig, GameState } from './types';

function cfg(melds: number, rounds = 1, skill = 0.85): GameConfig {
  return { melds, rounds, players: [0, 1, 2, 3].map((i) => ({ name: `P${i}`, isCpu: true, skill })) };
}

function seeded(seed: number): () => number {
  const h = { rng: seed };
  return () => {
    h.rng = (Math.imul(h.rng, 1664525) + 1013904223) | 0;
    return (h.rng >>> 0) / 4294967296;
  };
}

/** 牌は常に、山・手牌・副露・捨て牌のどこか 1 か所にある */
function checkTiles(s: GameState): void {
  const all = [...s.wall, ...s.players.flatMap((p) => [...p.hand, ...p.melds.flat(), ...p.discards])];
  expect(new Set(all).size).toBe(all.length);
  for (const p of s.players) expect(p.hand.length + 3 * p.melds.length).toBeGreaterThanOrEqual(3 * s.cfg.melds + 1);
}

function playOut(deck: Deck, melds: number, seed: number, rounds = 1) {
  const random = seeded(seed);
  let s = createGame(deck, cfg(melds, rounds), seed);
  const results = [];
  let guard = 0;
  while (s.phase !== 'gameEnd') {
    if (++guard > 20000) throw new Error('終わらない');
    if (s.phase === 'roundEnd') {
      results.push(s.result!);
      s = step(s, { type: 'next' }, deck);
      continue;
    }
    expect(pendingPlayer(s)).not.toBeNull();
    s = step(s, cpuAction(s, random), deck);
    checkTiles(s);
  }
  return { s, results };
}

describe('distance', () => {
  it('和了形は 0', () => {
    expect(distance([3, 3, 2], 2)).toBe(0);
    expect(distance([6, 2], 2)).toBe(0);
    expect(distance([5, 3], 2)).toBe(0);
  });
  it('聴牌は 1', () => {
    expect(distance([3, 2, 2], 2)).toBe(1);
    expect(distance([3, 3, 1], 2)).toBe(1);
    expect(distance([4, 3], 2)).toBe(1);
  });
  it('ばらばらの手', () => {
    expect(distance([1, 1, 1, 1, 1, 1, 1], 2)).toBe(5);
    expect(distance([], 1)).toBe(5);
  });
});

describe('payments', () => {
  it('ロンは放銃者が全額', () => expect(payments(4, 1, 2500, 3)).toEqual([0, 2500, 0, -2500]));
  it('ツモは 3 人で等分（100 点単位に切り上げ）', () => expect(payments(4, 0, 2500)).toEqual([2700, -900, -900, -900]));
});

describe.each(Object.entries(decks))('deck %s', (_, deck) => {
  it('組のデータが正しい', () => {
    const ids = new Set(deck.families.map((f) => f.id));
    expect(ids.size).toBe(deck.families.length);
    for (const f of deck.families) {
      expect(new Set(f.members.map((m) => m.face)).size, f.id).toBe(f.members.length);
      for (const r of f.related ?? []) expect(ids.has(r), `${f.id} → ${r}`).toBe(true);
      for (const m of f.members) expect(m.face && m.answer && m.kind, f.id).toBeTruthy();
    }
    expect(usableFamilies(deck).length).toBeGreaterThanOrEqual(familyCount(4));
  });

  it('クイズは 4 択で、正解が 1 つだけ', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const s = createGame(deck, cfg(4), seed);
      const q = s.quiz!;
      expect(q.choices.length).toBe(4);
      expect(new Set(q.choices).size).toBe(4);
      expect(q.choices[q.correct]).toBe(s.ctx.tiles[q.tile].def.answer);
    }
  });

  it.each([2, 3, 4])('CPU 同士で最後まで進む（面子 %i）', (melds) => {
    for (let seed = 1; seed <= 15; seed++) {
      const { s, results } = playOut(deck, melds, seed, 2);
      expect(results.length).toBe(2);
      expect(s.players.reduce((a, p) => a + p.score, 0) + s.pot).toBe(40000);
    }
  });
});

describe('化学', () => {
  it('同じ物質が複数の組に入っていない', () => {
    const faces = decks.chemistry.families.flatMap((f) => f.members.map((m) => m.face));
    expect(new Set(faces).size).toBe(faces.length);
  });
  it('related は双方向', () => {
    for (const f of decks.chemistry.families)
      for (const r of f.related ?? []) expect(decks.chemistry.families.find((g) => g.id === r)!.related, `${f.id} ↔ ${r}`).toContain(f.id);
  });
  it('同じ kind の中で答えが重複しない', () => {
    const seen = new Map<string, string>();
    for (const f of decks.chemistry.families)
      for (const m of f.members) {
        const key = `${m.kind}:${m.answer}`;
        expect(seen.get(key), `${m.face} と ${seen.get(key)}`).toBeUndefined();
        seen.set(key, m.face);
      }
  });
});

describe('balance', () => {
  it.each([2, 3, 4])('和了率と巡目（面子 %i）', (melds) => {
    let wins = 0;
    let turns = 0;
    const N = 200;
    for (let seed = 1; seed <= N; seed++) {
      const { results, s } = playOut(decks.english, melds, seed * 7919);
      if (results[0].type !== 'draw') {
        wins++;
        turns += s.players[results[0].winner!].turns;
      }
    }
    console.log(`melds=${melds} 和了率=${((wins / N) * 100).toFixed(0)}% 平均巡目=${(turns / wins).toFixed(1)}`);
    expect(wins / N).toBeGreaterThan(0.6);
  }, 60000);
});

describe('通信用の変換', () => {
  it('pack → JSON → unpack で同じ状態に戻る', async () => {
    const { pack, unpack } = await import('../online/serialize');
    for (const deck of Object.values(decks)) {
      let s = createGame(deck, cfg(3), 42);
      for (let i = 0; i < 30 && s.phase !== 'roundEnd'; i++) s = step(s, cpuAction(s, seeded(i)), deck);
      expect(unpack(JSON.parse(JSON.stringify(pack(s))), deck)).toEqual(s);
    }
  });
});

describe('リーチ', () => {
  it('宣言すると 1000 点を場に出し、以後はツモ切りしかできず、和了で役が付く', () => {
    let seen = 0;
    for (let seed = 1; seed <= 40 && seen < 5; seed++) {
      let s = createGame(decks.chemistry, cfg(3), seed);
      const rnd = () => 0.01;
      for (let i = 0; i < 3000 && s.phase !== 'gameEnd'; i++) {
        if (s.phase === 'roundEnd') {
          const r = s.result!;
          if (r.winner !== undefined && r.yaku.some((y) => y.name === 'リーチ')) seen++;
          s = step(s, { type: 'next' }, decks.chemistry);
          continue;
        }
        const a = cpuAction(s, rnd);
        const pot = s.pot;
        if (a.type !== 'discard') {
          s = step(s, a, decks.chemistry);
          continue;
        }
        const p = s.players[a.player];
        if (p.riichi != null) expect(a.tile).toBe(s.drawn);
        const score = p.score;
        s = step(s, a, decks.chemistry);
        if (a.riichi && s.phase !== 'roundEnd') {
          expect(s.pot).toBe(pot + 1000);
          expect(s.players[a.player].score).toBe(score - 1000);
        }
      }
    }
    expect(seen).toBeGreaterThan(0);
  });
});
