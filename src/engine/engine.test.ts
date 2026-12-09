import { describe, expect, it } from 'vitest';
import { decks } from '../data/decks';
import { cpuAction } from './ai';
import { emblemOf } from './emblem';
import { canTsumo, createGame, familyCount, pendingPlayer, START_SCORE, step, usableFamilies, winPreview } from './game';
import { distance } from './hand';
import { payments } from './score';
import { simulate, summarize } from './sim';
import type { CpuStyle, Deck, GameConfig, GameState, Player, Tile, TileDef, Yaku } from './types';
import { evaluate, hasRealYaku, YAKU, yakuTotal } from './yaku';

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
      expect(s.players.reduce((a, p) => a + p.score, 0) + s.pot).toBe(4 * START_SCORE);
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

// ---- 役 ----

type Spec = [fam: number, face: string, def?: Partial<TileDef>];

/** 手牌を直接組んだ局面。牌は spec の順に id 0.. を振り、役の判定に関係しない牌を山に足す。 */
function table(melds: number, hand: Spec[], over: { open?: Spec[][]; player?: Partial<Player>; state?: Partial<GameState> } = {}): GameState {
  const s = createGame(decks.english, cfg(melds), 1);
  const tiles: Tile[] = [];
  const mk = ([fam, face, def]: Spec): number => {
    tiles.push({ id: tiles.length, fam, def: { face, kind: tiles.length % 2 ? '名' : '副', answer: face, lv: 'B1', ...def } });
    return tiles.length - 1;
  };
  const ids = hand.map(mk);
  const open = (over.open ?? []).map((m) => m.map(mk));
  // 役に関係しない牌（品詞・難語の「その局でありふれた性質」の判定に使われる）
  const filler = Array.from({ length: 30 }, (_, i) => mk([21, `filler${i % 4}`, { kind: '動', lv: 'B1' }]));
  s.ctx = { tiles, families: Array.from({ length: 22 }, (_, i) => ({ id: `f${i}`, label: `f${i}` })) };
  s.wall = filler.slice(0, 10);
  s.dealer = 1;
  s.turn = 0;
  s.dora = 20;
  s.pot = 0;
  s.round = 0;
  s.players[0] = {
    hand: ids,
    melds: open,
    discards: [],
    score: START_SCORE,
    misses: 1,
    turns: 9,
    riichi: null,
    riichiTile: null,
    streak: 0,
    wins: 0,
    ...over.player,
  };
  Object.assign(s, over.state);
  return s;
}

const names = (ys: Yaku[]): string[] => ys.map((y) => y.name);
/** 3 枚とも違う牌の面子 */
const meld = (fam: number, pre = 'w'): Spec[] => [0, 1, 2].map((i) => [fam, `${pre}${fam}-${i}`]);
const pair = (fam: number, twin = false): Spec[] => [
  [fam, `p${fam}-0`],
  [fam, twin ? `p${fam}-0` : `p${fam}-1`],
];
const last = (s: GameState): number => s.players[0].hand[s.players[0].hand.length - 1];
const tsumo = (s: GameState): Yaku[] => evaluate(s, 0, 'tsumo', last(s));

describe('刻印', () => {
  it('形・色・個数は組の番号から', () => {
    expect(emblemOf(0)).toEqual({ shape: 0, ink: 0, count: 1 });
    expect(emblemOf(4)).toEqual({ shape: 1, ink: 1, count: 1 });
    expect(emblemOf(17)).toEqual({ shape: 2, ink: 2, count: 2 });
    expect(emblemOf(21)).toEqual({ shape: 0, ink: 1, count: 3 });
  });
});

describe('役', () => {
  it('定義は 40 個以上で、役満級は 48000 点以上', () => {
    expect(YAKU.length).toBeGreaterThanOrEqual(40);
    expect(new Set(YAKU.map((y) => y.name)).size).toBe(YAKU.length);
    const top = YAKU.filter((y) => y.tier === 3);
    expect(top.length).toBeGreaterThanOrEqual(5);
    for (const y of top) expect(y.pts).toBeGreaterThanOrEqual(48000);
    for (const y of YAKU) expect(y.desc.length).toBeGreaterThan(0);
  });

  it('和了形でなければ役は無い', () => {
    const s = table(2, [...meld(0), ...meld(1), [2, 'a'], [3, 'b']]);
    expect(tsumo(s)).toEqual([]);
  });

  it('門前ツモ: 和了・ツモ・門前。合計は pts の和', () => {
    // 組 0,4,8: 色 0,1,2 → 三色、形 0,1,2 → 三紋
    const s = table(2, [...meld(0), ...meld(4), ...pair(8)]);
    const y = tsumo(s);
    expect(names(y)).toEqual(expect.arrayContaining(['和了', 'ツモ', '門前', '三色', '三紋', '三者三様']));
    expect(yakuTotal(y)).toBe(Math.ceil(y.reduce((a, x) => a + x.pts, 0) / 100) * 100);
  });

  it('双子・双子面子（同じ牌を含む面子 2 つ）と三者三様は、点の高い分け方を選ぶ', () => {
    const s = table(2, [[0, 'a'], [0, 'a'], [0, 'b'], [4, 'c'], [4, 'c'], [4, 'd'], ...pair(8, true)]);
    const y = names(tsumo(s));
    expect(y).toContain('双子');
    expect(y).toContain('双子面子');
    expect(y).not.toContain('三者三様');
  });

  it('一族（同じ組の面子と雀頭）と二重面子', () => {
    const a = table(2, [...meld(0), ...pair(0), ...meld(4)]);
    expect(names(tsumo(a))).toContain('一族');
    const b = table(3, [...meld(0), ...meld(0, 'x'), ...meld(4), ...pair(8)]);
    expect(names(tsumo(b))).toContain('二重面子');
  });

  it('独占は役満級で、他の役は付かない', () => {
    const s = table(2, [...meld(0), ...meld(0, 'x'), ...pair(0)]);
    const y = tsumo(s);
    expect(names(y)).toEqual(['独占']);
    expect(yakuTotal(y)).toBe(48000);
  });

  it('一色は ×2（面子 3 つ以上）', () => {
    // 組 0,1,2,9 は全部色 0（朱）
    const s = table(3, [...meld(0), ...meld(1), ...meld(2), ...pair(9)]);
    const y = tsumo(s);
    const iy = y.find((x) => x.name === '一色')!;
    expect(iy.mult).toBe(2);
    expect(iy.tier).toBe(2);
    expect(yakuTotal(y)).toBe(Math.ceil((y.reduce((a, x) => a + x.pts, 0) * 2) / 100) * 100);
  });

  it('同紋（全部同じ形）', () => {
    // 組 0,3,6 は全部丸
    const s = table(3, [...meld(0), ...meld(3), ...meld(6), ...pair(9)]);
    expect(names(tsumo(s))).toContain('同紋');
  });

  it('品詞一色は品詞の名前で出る', () => {
    const verb = (f: number): Spec[] => [0, 1, 2].map((i) => [f, `v${f}${i}`, { kind: '形' }]);
    const s = table(2, [...verb(0), ...verb(4), [8, 'p', { kind: '形' }], [8, 'q', { kind: '形' }]]);
    const y = tsumo(s);
    expect(names(y)).toContain('形容詞一色');
    expect(y.find((x) => x.name === '形容詞一色')!.mult).toBe(2);
  });

  it('難語（全部 B2 以上）と難関（C1 以上を含む）', () => {
    const hard = (f: number, lv = 'B2'): Spec[] => [0, 1, 2].map((i) => [f, `h${f}${i}`, { lv }]);
    const s = table(2, [...hard(0), ...hard(4, 'C1'), [8, 'p', { lv: 'B2' }], [8, 'q', { lv: 'C2' }]]);
    const y = names(tsumo(s));
    expect(y).toContain('難語');
    expect(y).toContain('難関');
  });

  it('ドラは 1 枚ごと、裏ドラはリーチの和了だけ', () => {
    const s = table(2, [...meld(0), ...meld(4), ...pair(8)], { state: { dora: 0 }, player: { riichi: 3 } });
    const plain = tsumo(s);
    expect(plain.find((y) => y.name === 'ドラ 3')!.pts).toBe(1500);
    expect(names(plain).some((n) => n.startsWith('裏ドラ'))).toBe(false);
    const withUra = evaluate(s, 0, 'tsumo', last(s), { ura: true, uraFam: 8 });
    expect(withUra.find((y) => y.name === '裏ドラ 2')).toBeTruthy();
    const noRiichi = table(2, [...meld(0), ...meld(4), ...pair(8)]);
    expect(names(evaluate(noRiichi, 0, 'tsumo', last(noRiichi), { ura: true, uraFam: 8 })).some((n) => n.startsWith('裏ドラ'))).toBe(false);
  });

  it('リーチ・一発・ダブルリーチ・全問正解・速攻', () => {
    const s = table(2, [...meld(0), ...meld(4), ...pair(8)], { player: { riichi: 1, turns: 2, misses: 0 } });
    expect(names(tsumo(s))).toEqual(expect.arrayContaining(['リーチ', '一発', 'ダブルリーチ', '全問正解', '速攻', '優等生']));
  });

  it('海底・河底', () => {
    const s = table(2, [...meld(0), ...meld(4), ...pair(8)], { state: { wall: [] } });
    expect(names(tsumo(s))).toContain('海底');
    s.lastDiscard = { player: 2, tile: last(s) };
    expect(names(evaluate(s, 0, 'ron', last(s)))).toContain('河底');
  });

  it('天和・地和', () => {
    const s = table(2, [...meld(0), ...meld(4), ...pair(8)], { player: { turns: 1 } });
    expect(names(tsumo(s))).toEqual(['地和']);
    s.dealer = 0;
    expect(names(tsumo(s))).toEqual(['天和']);
  });

  it('大逆転・直撃', () => {
    const s = table(2, [...meld(0), ...meld(4), ...pair(8)]);
    s.players.forEach((p, i) => (p.score = [10000, 40000, 25000, 25000][i]));
    s.lastDiscard = { player: 1, tile: last(s) };
    expect(names(evaluate(s, 0, 'ron', last(s)))).toEqual(expect.arrayContaining(['大逆転', '直撃']));
  });

  it('リベンジ（間違えた牌と同じ組）と克服（間違えた牌そのもの）', () => {
    const base: Spec[] = [...meld(0), ...meld(4), [8, 'p'], [8, 'q']];
    const a = table(2, base);
    a.players[0].missed = [7];
    // id 7 は組 8 の 'q'。和了牌 'q'(id 7) → 克服
    expect(names(tsumo(a))).toContain('克服');
    const b = table(2, base);
    b.players[0].missed = [0];
    // 組 0 の牌を間違えたが、和了牌は組 8
    expect(names(tsumo(b))).not.toContain('リベンジ');
    b.players[0].missed = [6];
    expect(names(tsumo(b))).toContain('リベンジ');
  });

  it('博識は連続正解で段階', () => {
    const at = (streak: number): string[] => names(tsumo(table(2, [...meld(0), ...meld(4), ...pair(8)], { player: { streak } })));
    expect(at(10)).toContain('博識');
    expect(at(20)).toContain('大博識');
    expect(at(30)).toContain('超博識');
    expect(at(50)).toEqual(['博識の極み']);
  });

  it('裸単騎（全部ポンして 1 枚待ち）', () => {
    const s = table(2, pair(8), { open: [meld(0), meld(4)] });
    const y = names(tsumo(s));
    expect(y).toContain('裸単騎');
    expect(y).not.toContain('門前');
  });

  it('連荘・三連覇・親', () => {
    const s = table(2, [...meld(0), ...meld(4), ...pair(8)], { player: { run: 1 } });
    expect(names(tsumo(s))).toContain('連荘');
    s.players[0].run = 2;
    s.dealer = 0;
    expect(names(tsumo(s))).toEqual(expect.arrayContaining(['三連覇', '親']));
  });
});

describe('1 役しばり', () => {
  // 鳴いていて誤答あり、刻印もそろわない手（組 4・0・9: 形 2 種・色 2 種・個数 2 種）。同じ牌を含む面子は 1 つだけ
  const plain = (shibari?: boolean): GameState => {
    const s = table(2, [...meld(0), [9, 'x'], [9, 'y']], { open: [[[4, 'o'], [4, 'o'], [4, 'o2']]], state: { cfg: { ...cfg(2), shibari } } });
    s.players[0].hand = s.players[0].hand.slice(0, 4);
    s.lastDiscard = { player: 2, tile: 4 };
    return s;
  };

  it('役が「和了」だけなら和了れない（しばりなしなら和了れる）', () => {
    const s = plain();
    expect(names(evaluate(s, 0, 'ron', 4))).toEqual(['和了']);
    expect(winPreview(s, 0, 4, 'ron')).toEqual({ ok: false, yaku: [{ ...YAKU[0] }], total: 1000 });
    expect(winPreview(plain(false), 0, 4, 'ron').ok).toBe(true);
    // ツモなら「ツモ」が付く
    const t = plain();
    t.players[0].hand.push(4);
    expect(hasRealYaku(evaluate(t, 0, 'tsumo', 4))).toBe(true);
  });

  it('winPreview は和了形でなければ ok=false、しばりを反映する', () => {
    const s = table(2, [...meld(0), ...meld(4), [8, 'p']]);
    expect(winPreview(s, 0, 0, 'ron').ok).toBe(false);
    s.ctx.tiles.push({ id: s.ctx.tiles.length, fam: 8, def: { face: 'q', kind: '名', answer: 'q' } });
    const w = winPreview(s, 0, s.ctx.tiles.length - 1, 'ron');
    expect(w.ok).toBe(true);
    expect(w.total).toBe(yakuTotal(w.yaku));
    expect(w.yaku.length).toBeGreaterThan(1);
  });

  it('canTsumo はしばりを見る', () => {
    const s = table(2, [...meld(0), ...meld(4), ...pair(8)]);
    s.phase = 'act';
    s.drawn = last(s);
    expect(canTsumo(s, 0)).toBe(true);
  });
});

describe('状態の項目', () => {
  it('連続正解・和了回数・開始点', () => {
    const c = { ...cfg(2, 2), startScore: 30000 };
    const random = seeded(3);
    let s = createGame(decks.english, c, 3);
    expect(s.players.every((p) => p.score === 30000 && p.streak === 0 && p.wins === 0)).toBe(true);
    expect(s.dora).toBeGreaterThanOrEqual(0);
    expect(s.dora).toBeLessThan(s.ctx.families.length);
    let wins = 0;
    while (s.phase !== 'gameEnd') {
      if (s.phase === 'roundEnd') {
        if (s.result!.winner !== undefined) wins++;
        expect(s.result!.tier).toBeGreaterThanOrEqual(0);
        s = step(s, { type: 'next' }, decks.english);
        continue;
      }
      const a = cpuAction(s, random);
      const before = s.players[pendingPlayer(s)!].streak;
      const quiz = s.quiz;
      s = step(s, a, decks.english);
      if (quiz && a.type === 'answer') expect(s.players[a.player].streak).toBe(a.choice === quiz.correct ? before + 1 : 0);
    }
    expect(s.players.reduce((a, p) => a + p.wins, 0)).toBe(wins);
    expect(s.players.reduce((a, p) => a + p.score, 0) + s.pot).toBe(4 * 30000);
  });

  it('新しい項目が無い古い状態でも進む', () => {
    let s = createGame(decks.chemistry, cfg(2, 2), 5);
    const old = s as unknown as Record<string, unknown>;
    delete old.dora;
    delete old.ura;
    for (const p of s.players as unknown as Record<string, unknown>[]) for (const k of ['streak', 'wins', 'missed', 'totalMisses', 'chase', 'run']) delete p[k];
    const random = seeded(5);
    for (let i = 0; i < 3000 && s.phase !== 'gameEnd'; i++) s = step(s, s.phase === 'roundEnd' ? { type: 'next' } : cpuAction(s, random), decks.chemistry);
    expect(s.phase).toBe('gameEnd');
  });
});

// ---- 第 3 版: 裏ドラの時機・苦手の役・協力戦 ----

describe('裏ドラは和了の時に引く', () => {
  it('配牌の時点でも対局中も状態に裏ドラが無く、リーチの和了でだけ結果に出る', () => {
    let seen = 0;
    for (let seed = 1; seed <= 60 && seen < 5; seed++) {
      const random = seeded(seed);
      let s = createGame(decks.english, cfg(2, 2), seed);
      expect('ura' in s).toBe(false);
      for (let i = 0; i < 5000 && s.phase !== 'gameEnd'; i++) {
        if (s.phase === 'roundEnd') {
          const r = s.result!;
          const riichi = r.winner !== undefined && s.players[r.winner].riichi != null;
          if (riichi) {
            seen++;
            expect(r.uraDora).toBeGreaterThanOrEqual(0);
            expect(r.uraDora).toBeLessThan(s.ctx.families.length);
            expect(r.uraDora).not.toBe(s.dora);
          } else expect(r.uraDora).toBeUndefined();
          s = step(s, { type: 'next' }, decks.english);
          expect('ura' in s).toBe(false);
          continue;
        }
        s = step(s, cpuAction(s, random), decks.english);
        expect('ura' in s).toBe(false);
      }
    }
    expect(seen).toBeGreaterThan(0);
  });

  it('同じ状態から同じ和了なら同じ裏ドラ（乱数は状態の rng から）', () => {
    let found = false;
    for (let seed = 1; seed <= 80 && !found; seed++) {
      const random = seeded(seed);
      let s = createGame(decks.english, cfg(2), seed);
      for (let i = 0; i < 3000 && s.phase !== 'roundEnd'; i++) {
        const a = cpuAction(s, random);
        if (a.type === 'tsumo' && s.players[a.player].riichi != null) {
          const x = step(s, a, decks.english);
          const y = step(JSON.parse(JSON.stringify(s)) as GameState, a, decks.english);
          expect(x.result!.uraDora).toBe(y.result!.uraDora);
          expect(x.rng).not.toBe(s.rng);
          found = true;
          break;
        }
        s = step(s, a, decks.english);
      }
    }
    expect(found).toBe(true);
  });
});

describe('苦手の役', () => {
  const human = (s: GameState, weak: string[]): GameState => {
    s.cfg = { ...s.cfg, players: s.cfg.players.map((p, i) => (i === 0 ? { ...p, isCpu: false, weak } : p)) };
    return s;
  };
  const hand = (): Spec[] => [...meld(0), ...meld(4), ...pair(8)];

  it('定義に説明つきで入っている', () => {
    const a = YAKU.find((y) => y.name === '苦手克服')!;
    const b = YAKU.find((y) => y.name === '弱点制覇')!;
    expect(a.tier).toBe(1);
    expect(a.mult).toBeUndefined();
    expect(b.tier).toBe(2);
    expect(b.mult).toBe(2);
    expect(a.desc && b.desc).toBeTruthy();
  });

  it('苦手な牌 3 枚以上で苦手克服、全部で弱点制覇（倍率）', () => {
    const two = human(table(2, hand()), ['w0-0', 'w0-1']);
    expect(names(tsumo(two))).not.toContain('苦手克服');
    const three = human(table(2, hand()), ['w0-0', 'w0-1', 'p8-1', 'nothing']);
    expect(names(tsumo(three))).toContain('苦手克服');
    expect(names(tsumo(three))).not.toContain('弱点制覇');
    const all = human(table(2, hand()), hand().map(([, f]) => f));
    const y = tsumo(all);
    expect(names(y)).toContain('弱点制覇');
    expect(names(y)).not.toContain('苦手克服');
    const sum = y.reduce((a, x) => a + x.pts, 0);
    const mult = y.reduce((a, x) => a * (x.mult ?? 1), 1);
    expect(yakuTotal(y)).toBe(Math.min(36000, Math.ceil((sum * Math.min(4, mult)) / 100) * 100));
  });

  it('副露の牌も数える', () => {
    const s = human(table(2, pair(8), { open: [meld(0), meld(4)] }), ['w0-0', 'w4-1', 'w4-2']);
    expect(names(tsumo(s))).toContain('苦手克服');
  });

  it('CPU には付かない', () => {
    const s = table(2, hand());
    s.cfg = { ...s.cfg, players: s.cfg.players.map((p, i) => (i === 0 ? { ...p, weak: hand().map(([, f]) => f) } : p)) };
    expect(names(tsumo(s)).some((n) => n === '苦手克服' || n === '弱点制覇')).toBe(false);
  });

  it('しばりを満たす役として数える', () => {
    const s = human(table(2, [...meld(0), [9, 'x'], [9, 'y']], { open: [[[4, 'o'], [4, 'o'], [4, 'o2']]] }), ['w0-0', 'w0-1', 'x']);
    s.players[0].hand = s.players[0].hand.slice(0, 4);
    s.lastDiscard = { player: 2, tile: 4 };
    expect(names(evaluate(s, 0, 'ron', 4))).toEqual(['和了', '苦手克服']);
    expect(winPreview(s, 0, 4, 'ron').ok).toBe(true);
  });
});

describe('協力戦', () => {
  const coop = (melds: number, rounds: number, skill = 0.85): GameConfig => ({ ...cfg(melds, rounds, skill), mode: 'coop' });

  it('対戦には team が無く、協力戦は目標 8000×局数・許し 5 で始まる', () => {
    expect('team' in createGame(decks.english, cfg(2, 3), 1)).toBe(false);
    const s = createGame(decks.english, coop(2, 3), 1);
    expect(s.team).toEqual({ score: 0, target: 24000, lives: 5 });
    const t = createGame(decks.english, { ...coop(2, 2), coopLives: 8, coopTargetPerRound: 5000 }, 1);
    expect(t.team).toEqual({ score: 0, target: 10000, lives: 8 });
  });

  it('ロンは無く、点のやりとりもリーチ棒も無く、和了の点が組に入る。局ごとに許しが戻る', () => {
    let wins = 0;
    let riichi = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const random = seeded(seed);
      // 誤答の許しが尽きにくいよう、正答率を高めにする
      let s = createGame(decks.english, coop(2, 3, 0.95), seed);
      let sum = 0;
      for (let i = 0; i < 20000 && s.phase !== 'gameEnd'; i++) {
        if (s.phase === 'roundEnd') {
          const r = s.result!;
          expect(r.type).not.toBe('ron');
          expect(r.deltas.every((d) => d === 0)).toBe(true);
          if (r.type === 'tsumo') {
            wins++;
            sum += r.total;
          }
          expect(r.coop).toEqual({ score: sum, target: 24000, cleared: sum >= 24000, lives: s.team!.lives });
          s = step(s, { type: 'next' }, decks.english);
          if (s.phase !== 'gameEnd') expect(s.team!.lives).toBe(5);
          continue;
        }
        if (s.phase === 'claim') expect(s.claims.every((c) => c.type === 'pon')).toBe(true);
        s = step(s, cpuAction(s, random), decks.english);
        riichi += s.events.filter((e) => e.t === 'riichi').length;
        checkTiles(s);
        expect(s.pot).toBe(0);
        expect(s.players.every((p) => p.score === START_SCORE)).toBe(true);
        expect(JSON.parse(JSON.stringify(s.team))).toEqual(s.team);
      }
      expect(s.phase).toBe('gameEnd');
      expect(s.team!.score).toBe(sum);
    }
    expect(wins).toBeGreaterThan(20);
    expect(riichi).toBeGreaterThan(0);
  });

  it('CPU の誤答では許しが減らない', () => {
    let s = createGame(decks.english, coop(3, 2), 7);
    while (s.phase !== 'quiz') s = step(s, cpuAction(s, seeded(1)), decks.english);
    const q = s.quiz!;
    s = step(s, { type: 'answer', player: q.player, choice: (q.correct + 1) % 4 }, decks.english);
    expect(s.team!.lives).toBe(5);
  });

  it('人間の誤答のたびに許しが減り、0 で流局', () => {
    const c = coop(3, 2);
    c.players = c.players.map((p) => ({ ...p, isCpu: false }));
    let s = createGame(decks.english, c, 7);
    const deck = decks.english;
    let misses = 0;
    while (s.phase !== 'roundEnd') {
      if (s.phase === 'quiz') {
        const q = s.quiz!;
        s = step(s, { type: 'answer', player: q.player, choice: (q.correct + 1) % 4 }, deck);
        misses++;
        if (s.phase !== 'roundEnd') expect(s.team!.lives).toBe(5 - misses);
        continue;
      }
      s = step(s, cpuAction(s, seeded(misses)), deck);
    }
    expect(misses).toBe(5);
    expect(s.result!.type).toBe('draw');
    expect(s.result!.coop).toEqual({ score: 0, target: 16000, cleared: false, lives: 0 });
    expect(s.events.some((e) => e.t === 'exhausted')).toBe(true);
    s = step(s, { type: 'next' }, deck);
    expect(s.team!.lives).toBe(5);
  });

  it('ロンの予告は役があっても ok にならない', () => {
    const s = table(2, [...meld(0), ...meld(4), [8, 'p']], { state: { cfg: coop(2, 1) } });
    s.ctx.tiles.push({ id: s.ctx.tiles.length, fam: 8, def: { face: 'q', kind: '名', answer: 'q' } });
    expect(winPreview(s, 0, s.ctx.tiles.length - 1, 'ron').ok).toBe(false);
    expect(winPreview(s, 0, s.ctx.tiles.length - 1, 'ron').yaku.length).toBeGreaterThan(0);
  });

  it('古い協力戦の状態（team が無い）でも進む', () => {
    let s = createGame(decks.chemistry, coop(2, 2), 5);
    delete s.team;
    const random = seeded(5);
    for (let i = 0; i < 5000 && s.phase !== 'gameEnd'; i++) s = step(s, s.phase === 'roundEnd' ? { type: 'next' } : cpuAction(s, random), decks.chemistry);
    expect(s.phase).toBe('gameEnd');
    expect(s.team!.target).toBe(16000);
  });

  it('通信用の変換で同じ状態に戻る', async () => {
    const { pack, unpack } = await import('../online/serialize');
    let s = createGame(decks.english, coop(3, 2), 42);
    for (let i = 0; i < 40 && s.phase !== 'roundEnd'; i++) s = step(s, cpuAction(s, seeded(i)), decks.english);
    expect(unpack(JSON.parse(JSON.stringify(pack(s))), decks.english)).toEqual(s);
  });
});

// ---- CPU の性格（軽い版。大きな集計は SIM_GAMES=50 などで sim.test を回す） ----

describe('CPU の性格', () => {
  it('流局が多すぎず、2000 点未満の和了が 1 割未満で、ガチがザコより強い', () => {
    const mixed: CpuStyle[] = ['gachi', 'roman', 'zako', 'gachi'];
    let draws = 0;
    let rounds = 0;
    const totals: number[] = [];
    const rank: Record<string, [number, number]> = {};
    for (const melds of [2, 3, 4]) {
      const st = simulate(decks.english, { melds, styles: mixed, games: 8, seed: melds });
      console.log(`melds=${melds}\n${summarize(st)}`);
      draws += st.draws;
      rounds += st.rounds;
      totals.push(...st.totals);
      for (const [k, o] of Object.entries(st.styles)) {
        rank[k] ??= [0, 0];
        rank[k][0] += o.rankSum;
        rank[k][1] += o.seats;
      }
    }
    expect(draws / rounds).toBeLessThan(0.25);
    expect(totals.filter((t) => t < 2000).length / totals.length).toBeLessThan(0.1);
    const avg = (k: string): number => rank[k][0] / rank[k][1];
    expect(avg('gachi')).toBeLessThan(avg('zako'));
  }, 60000);
});

// 大きな集計: SIM_GAMES=50 npx vitest run src/engine -t 大きな集計 --silent=false（既定では動かさない）
const simEnv = ((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {}) as Record<string, string | undefined>;
const SIM_GAMES = Number(simEnv.SIM_GAMES ?? 0);
describe.skipIf(!SIM_GAMES)('大きな集計', () => {
  const combos: CpuStyle[][] = [
    ['gachi', 'gachi', 'gachi', 'gachi'],
    ['roman', 'roman', 'roman', 'roman'],
    ['zako', 'zako', 'zako', 'zako'],
    ['gachi', 'roman', 'zako', 'gachi'],
    ['roman', 'roman', 'zako', 'gachi'],
  ];
  it.each(['english', 'chemistry'] as const)('%s', (key) => {
    for (const melds of [2, 3, 4])
      for (const styles of combos) {
        const st = simulate(decks[key], { melds, styles, games: SIM_GAMES });
        console.log(`== ${key} melds=${melds} ${styles.join(',')}\n${summarize(st)}`);
        console.log(JSON.stringify(Object.entries(st.yaku).sort((a, b) => b[1] - a[1])));
      }
  }, 900000);
});
