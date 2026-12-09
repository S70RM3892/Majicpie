import { beforeEach, describe, expect, it, vi } from 'vitest';

// node には localStorage が無いので、試験の間だけ置く（import より先に）
vi.hoisted(() => {
  const mem = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, String(v)),
    removeItem: (k: string) => void mem.delete(k),
    clear: () => mem.clear(),
  };
});

import { buy, chestState, claimable, CHEST_SEQ, exportMeta, getMeta, importMeta, openChest, reward, setProgressSource, unlockState, type ProgressSnapshot } from './index';
import { BY_ID, DEFAULT_IDS, SKINS } from './skins';
import { COND_KINDS } from './unlocks';
import { reloadMeta, resetMeta } from './store';

const KEY = 'majicpie.meta.v1';
const empty = (): ProgressSnapshot => ({ stages: [0, 0, 0, 0, 0, 0], byDeck: {}, familiesAt4: {}, weakCleared: 0, typedOk: 0, reviews: 0 });
const stamps = () => getMeta().stamps ?? 0;
const ext = () => (getMeta() as unknown as { ext: Record<string, number> }).ext;

beforeEach(() => {
  localStorage.clear();
  resetMeta();
  setProgressSource(empty);
});

describe('移行', () => {
  it('コインを 50 枚 = 1 個のスタンプに 1 度だけ移し、スキンは残す', () => {
    localStorage.setItem(KEY, JSON.stringify({ coins: 1234, owned: ['tile.blue', 'tile.lava', 'nope'], level: 7, xp: 10 }));
    reloadMeta();
    const m = getMeta();
    expect(m.stamps).toBe(24);
    expect(m.coins).toBe(0);
    expect(ext().econ).toBe(2);
    expect(ext().stampsEarned).toBe(24);
    expect(m.owned).toContain('tile.lava');
    expect(m.owned).not.toContain('nope');
    expect(m.level).toBe(7);
    // 読み直しても増えない
    reloadMeta();
    expect(stamps()).toBe(24);
  });

  it('移行前に stamps があれば足す', () => {
    localStorage.setItem(KEY, JSON.stringify({ coins: 100, stamps: 5 }));
    reloadMeta();
    expect(stamps()).toBe(7);
  });

  it('新しい保存はコイン 0・移行済み', () => {
    expect(getMeta().coins).toBe(0);
    expect(stamps()).toBe(0);
    expect(ext().econ).toBe(2);
  });
});

describe('スタンプの与え方', () => {
  it('stage: 段階 3 以下 1 個、4 で 2 個、5 で 3 個。上がっていなければ 0', () => {
    const st = (from: number, to: number) => reward({ t: 'stage', deckId: 'english', face: 'x', from, to }).stamps;
    expect(st(0, 1)).toBe(1);
    expect(st(2, 3)).toBe(1);
    expect(st(3, 4)).toBe(2);
    expect(st(4, 5)).toBe(3);
    expect(st(3, 3)).toBe(0);
    expect(st(4, 0)).toBe(0);
    expect(stamps()).toBe(7);
    expect(ext().stampsEarned! - (ext().stampsSpent ?? 0)).toBe(stamps());
  });

  it('quiz / round / game / drill / daily ではコインもスタンプも増えない', () => {
    reward({ t: 'quiz', ok: true, streak: 30 });
    reward({ t: 'round', won: true, total: 48000, yaku: ['和了', 'リーチ'], tier: 3 });
    reward({ t: 'game', rank: 1, players: 4, online: true });
    reward({ t: 'drill', correct: 30, total: 30 });
    reward({ t: 'daily' });
    expect(stamps()).toBe(0);
    expect(getMeta().coins).toBe(0);
    expect(getMeta().xp + getMeta().level).toBeGreaterThan(1); // 経験値は入る
    expect(getMeta().achievements.length).toBeGreaterThan(0); // 実績も入る（報酬は無い）
    expect(stamps()).toBe(0);
  });

  it('dojo: 初回は定着 20 語ごとに 1 個（上限 100）、以後は増分', () => {
    expect(reward({ t: 'dojo', reviewCorrect: 5000, firm: 450 }).stamps).toBe(22);
    // 復習の正答 10 回ごとに 1 個 + 定着 1 語ごとに 1 個
    expect(reward({ t: 'dojo', reviewCorrect: 5025, firm: 453 }).stamps).toBe(2 + 3);
    // 端数は次に持ち越す（5025 → 5031 で 10 の位が 1 つ進む）
    expect(reward({ t: 'dojo', reviewCorrect: 5031, firm: 453 }).stamps).toBe(1);
    // 減って戻っても稼げない
    expect(reward({ t: 'dojo', reviewCorrect: 5031, firm: 400 }).stamps).toBe(0);
    expect(reward({ t: 'dojo', reviewCorrect: 5031, firm: 453 }).stamps).toBe(0);
    // 1 回の上限 200
    expect(reward({ t: 'dojo', reviewCorrect: 9000, firm: 1000 }).stamps).toBe(200);
  });

  it('dojo: 初回の上限は 100', () => {
    expect(reward({ t: 'dojo', reviewCorrect: 0, firm: 5000 }).stamps).toBe(100);
  });
});

describe('箱', () => {
  it('復習 20 回で 1 つたまり、中身は決まった順番', () => {
    for (let i = 0; i < 19; i++) reward({ t: 'review' });
    expect(chestState().ready).toBe(0);
    expect(chestState().toNext).toBe(1);
    reward({ t: 'review' });
    expect(chestState().ready).toBe(1);
    for (let i = 0; i < 20 * 5; i++) reward({ t: 'review' });
    expect(chestState().ready).toBe(6);
    const got = [];
    let before = stamps();
    for (let i = 0; i < 6; i++) {
      const r = openChest()!;
      expect(r.idx).toBe(i);
      expect(r.stamps).toBe(CHEST_SEQ[i].stamps);
      expect(stamps() - before).toBe(r.stamps);
      before = stamps();
      got.push(r);
    }
    expect(openChest()).toBeNull();
    // 4 個目は N スキン
    expect(got[3].skin?.rarity).toBe('N');
    expect(getMeta().owned).toContain(got[3].skin!.id);
    expect(got.filter((r) => r.skin).length).toBe(1);
    // スタンプは 2〜5
    for (const r of got) expect(r.stamps).toBeGreaterThanOrEqual(2), expect(r.stamps).toBeLessThanOrEqual(5);
  });
});

describe('交換と条件', () => {
  it('全スキンに解放条件があり、レア度ごとの決まりに合う', () => {
    for (const s of SKINS) {
      if (DEFAULT_IDS.has(s.id)) expect(s.unlock.k).toBe('free');
      else if (s.rarity === 'N') expect(s.unlock.k === 'stamp' && s.unlock.cost >= 3 && s.unlock.cost <= 6).toBe(true);
      else if (s.rarity === 'R') expect(s.unlock.k === 'stamp' && s.unlock.cost >= 10 && s.unlock.cost <= 20).toBe(true);
      else if (s.rarity === 'SR') expect(s.unlock.k).toBe('cond');
      else expect(s.unlock.k).toBe('retest');
    }
    const kinds = new Set(SKINS.flatMap((s) => (s.unlock.k === 'cond' ? [s.unlock.c] : [])));
    expect(kinds.size).toBeGreaterThanOrEqual(12);
    expect(COND_KINDS.every((k) => kinds.has(k))).toBe(true);
  });

  it('スタンプで交換する。足りなければできない', () => {
    const n = SKINS.find((s) => s.rarity === 'N' && s.unlock.k === 'stamp')!;
    const cost = n.unlock.k === 'stamp' ? n.unlock.cost : 0;
    expect(unlockState(n.id).can).toBe(false);
    expect(buy(n.id)).toBe(false);
    for (let i = 0; i < cost + 1; i++) reward({ t: 'stage', deckId: 'english', face: `f${i}`, from: 0, to: 1 });
    expect(unlockState(n.id).can).toBe(true);
    expect(buy(n.id)).toBe(true);
    expect(stamps()).toBe(1);
    expect(ext().stampsSpent).toBe(cost);
    expect(getMeta().owned).toContain(n.id);
    expect(unlockState(n.id).owned).toBe(true);
    expect(buy(n.id)).toBe(false);
  });

  it('条件の SR は満たしたら受け取れる。自動では入らない', () => {
    const id = 'tile.jade'; // 化学で全員段階 4 以上の組が 5 つ
    expect(BY_ID.get(id)!.unlock).toMatchObject({ k: 'cond', c: 'famAt4', deck: 'chemistry' });
    expect(claimable()).not.toContain(id);
    setProgressSource(() => ({ ...empty(), familiesAt4: { chemistry: 3 } }));
    expect(unlockState(id).progress).toBeCloseTo(0.6);
    expect(unlockState(id).text).toContain('3 / 5');
    setProgressSource(() => ({ ...empty(), familiesAt4: { chemistry: 5 } }));
    expect(claimable()).toContain(id);
    expect(getMeta().owned).not.toContain(id);
    expect(buy(id)).toBe(true);
    expect(getMeta().owned).toContain(id);
    expect(claimable()).not.toContain(id);
  });

  it('道場の累計で開く SR', () => {
    reward({ t: 'dojo', reviewCorrect: 0, firm: 0 });
    reward({ t: 'dojo', reviewCorrect: 1200, firm: 120 });
    expect(claimable()).toEqual(expect.arrayContaining(['cutin.aurora', 'world.aurora', 'frame.lava']));
    expect(claimable()).not.toContain('tile.aurora'); // 300 語
  });

  it('SSR は再テストに合格した牌の数で開く（段階 4 以上 / 段階 5）', () => {
    setProgressSource(() => ({ ...empty(), stages: [0, 0, 0, 0, 8, 2] }));
    expect(unlockState('frame.star').can).toBe(true); // 段階 4 以上 10 枚
    expect(unlockState('fx.rainbow').can).toBe(false); // 段階 5 が 50 枚
    expect(unlockState('fx.rainbow').progress).toBeCloseTo(2 / 50);
  });

  it('出どころが壊れていても落ちない', () => {
    setProgressSource(() => {
      throw new Error('x');
    });
    expect(unlockState('tile.jade').can).toBe(false);
    setProgressSource(() => ({}) as ProgressSnapshot);
    expect(unlockState('tile.blackgold').progress).toBe(0);
  });
});

describe('同期の合成', () => {
  it('counters は大きい方、owned と実績は和集合、帳簿は大きい方、装備は新しい側', () => {
    // 相手の端末
    for (let i = 0; i < 5; i++) reward({ t: 'stage', deckId: 'english', face: `a${i}`, from: 3, to: 4 }); // +10
    reward({ t: 'quiz', ok: true, streak: 40 });
    const n = SKINS.find((s) => s.rarity === 'N' && s.unlock.k === 'stamp')!;
    buy(n.id);
    const raw = JSON.parse(exportMeta());
    raw.meta.equipped.tile = n.id;
    raw.meta.ext.equipAt = Date.now() + 1000;
    raw.meta.level = 9;
    raw.meta.xp = 3;
    const theirs = JSON.stringify(raw);
    const theirSpent = raw.meta.ext.stampsSpent as number;

    // 自分の端末
    localStorage.clear();
    resetMeta();
    for (let i = 0; i < 20; i++) reward({ t: 'stage', deckId: 'english', face: `b${i}`, from: 0, to: 1 }); // +20
    reward({ t: 'quiz', ok: false, streak: 0 });
    const r = SKINS.find((s) => s.rarity === 'R' && s.unlock.k === 'stamp' && s.unlock.cost <= 20)!;
    buy(r.id);
    const mySpent = ext().stampsSpent!;

    importMeta(theirs);
    const m = getMeta();
    expect(m.owned).toEqual(expect.arrayContaining([n.id, r.id]));
    expect(m.counters.quizOk).toBe(1);
    expect(m.counters.quizNg).toBe(1);
    expect(m.counters.bestStreak).toBe(40);
    expect(ext().stampsEarned).toBe(20);
    expect(ext().stampsSpent).toBe(Math.max(theirSpent, mySpent));
    expect(m.stamps).toBe(20 - Math.max(theirSpent, mySpent));
    expect(m.level).toBe(9);
    expect(m.xp).toBe(3);
    expect(m.equipped.tile).toBe(n.id);
    expect(m.achievements.length).toBeGreaterThan(0);

    // 古い装備の時刻なら装備は変えない
    const raw2 = JSON.parse(theirs);
    raw2.meta.equipped.tile = 'tile.ivory';
    raw2.meta.ext.equipAt = 1;
    importMeta(JSON.stringify(raw2));
    expect(getMeta().equipped.tile).toBe(n.id);
  });

  it('移行前の保存を受け取ったら、同じ決まりで移してから合成する', () => {
    importMeta(JSON.stringify({ coins: 500, owned: ['tile.blue'] }));
    expect(stamps()).toBe(10);
    expect(getMeta().coins).toBe(0);
    expect(getMeta().owned).toContain('tile.blue');
  });

  it('読めない文字列では何も変えない', () => {
    reward({ t: 'stage', deckId: 'english', face: 'x', from: 0, to: 1 });
    importMeta('{broken');
    importMeta('null');
    importMeta('123');
    expect(stamps()).toBe(1);
  });
});
