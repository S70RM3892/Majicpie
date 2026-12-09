// スキンの解放条件。スタンプで交換（N / R）、覚え具合の条件（SR）、長い間隔の再テスト（SSR）。
// 判定の材料は ProgressSnapshot（study から）と道場の累計（ext.dojoRC / ext.dojoFirm）だけ。
import type { ProgressSnapshot, Rarity } from './index';

/** 条件の種類。SR に割り当てる */
export type CondKind =
  | 'stage1' // 段階 1 以上の牌
  | 'stage2' // 段階 2 以上（翌日の再テストに合格）
  | 'stage3' // 段階 3 以上
  | 'deckStage1' // あるデッキで段階 1 以上
  | 'deckStage3' // あるデッキで段階 3 以上
  | 'famAt4' // あるデッキで全員段階 4 以上の組
  | 'famAt4All' // 全デッキで全員段階 4 以上の組
  | 'weakCleared' // 苦手を克服した牌
  | 'typedOk' // 綴りの正解
  | 'reviews' // 期限の来た牌の復習
  | 'dojoFirm' // 道場で定着した語
  | 'dojoReview' // 道場の復習の正答
  | 'decks'; // 段階 3 以上が 20 枚以上あるデッキの数

export const COND_KINDS: CondKind[] = ['stage1', 'stage2', 'stage3', 'deckStage1', 'deckStage3', 'famAt4', 'famAt4All', 'weakCleared', 'typedOk', 'reviews', 'dojoFirm', 'dojoReview', 'decks'];

export type Unlock =
  | { k: 'free' }
  | { k: 'stamp'; cost: number }
  | { k: 'cond'; c: CondKind; n: number; deck?: string }
  | { k: 'retest'; stage: 4 | 5; count: number };

/** 道場の累計（meta の ext に覚えている最大値） */
export interface DojoTotals {
  reviewCorrect: number;
  firm: number;
}

const DECKS_PER = 20;

// SR: 全部に条件を 1 つずつ
const SR: Record<string, Unlock> = {
  'tile.blackgold': { k: 'cond', c: 'stage3', n: 100 },
  'tile.jade': { k: 'cond', c: 'famAt4', deck: 'chemistry', n: 5 },
  'tile.amethyst': { k: 'cond', c: 'typedOk', n: 100 },
  'tile.lava': { k: 'cond', c: 'weakCleared', n: 20 },
  'tile.aurora': { k: 'cond', c: 'dojoFirm', n: 300 },
  'table.blackgold': { k: 'cond', c: 'stage3', n: 300 },
  'table.lava': { k: 'cond', c: 'weakCleared', n: 50 },
  'table.jade': { k: 'cond', c: 'deckStage3', deck: 'chemistry', n: 60 },
  'table.cosmos': { k: 'cond', c: 'famAt4All', n: 10 },
  'world.aurora': { k: 'cond', c: 'dojoReview', n: 1000 },
  'world.twinsun': { k: 'cond', c: 'decks', n: 2 },
  'world.crystal': { k: 'cond', c: 'stage2', n: 200 },
  'world.nebula': { k: 'cond', c: 'reviews', n: 500 },
  'cutin.gold': { k: 'cond', c: 'stage1', n: 300 },
  'cutin.aurora': { k: 'cond', c: 'dojoFirm', n: 100 },
  'cutin.orbit': { k: 'cond', c: 'reviews', n: 200 },
  'fx.gold': { k: 'cond', c: 'deckStage3', deck: 'english', n: 150 },
  'fx.aurora': { k: 'cond', c: 'typedOk', n: 30 },
  'fx.crystal': { k: 'cond', c: 'deckStage1', deck: 'chemistry', n: 100 },
  'frame.gold': { k: 'cond', c: 'famAt4', deck: 'english', n: 10 },
  'frame.lava': { k: 'cond', c: 'dojoReview', n: 300 },
  'frame.ice': { k: 'cond', c: 'stage2', n: 50 },
};

// SSR: 7 日後（段階 4）/ 21 日後（段階 5）の再テストに届いた牌の数
const SSR: Record<string, Unlock> = {
  'frame.star': { k: 'retest', stage: 4, count: 10 },
  'cutin.supernova': { k: 'retest', stage: 4, count: 30 },
  'tile.starchart': { k: 'retest', stage: 4, count: 50 },
  'fx.rainbow': { k: 'retest', stage: 5, count: 50 },
  'table.royal': { k: 'retest', stage: 4, count: 100 },
  'tile.rainbow': { k: 'retest', stage: 5, count: 100 },
  'world.galaxy': { k: 'retest', stage: 4, count: 200 },
  'table.rainbow': { k: 'retest', stage: 5, count: 200 },
  'world.rainbow': { k: 'retest', stage: 5, count: 300 },
};

/**
 * 1 つのスキンの解放条件を決める。nth は同じ枠・同じレア度の中の順番（値段を散らすため）。
 * SR / SSR は表に無ければ（スキンが足されたとき）、いちばん軽い条件にしておく。
 */
export function unlockFor(id: string, rarity: Rarity, nth: number, isDefault: boolean): Unlock {
  if (isDefault) return { k: 'free' };
  if (rarity === 'N') return { k: 'stamp', cost: 3 + (nth % 4) };
  if (rarity === 'R') return { k: 'stamp', cost: 10 + ((nth * 3) % 11) };
  if (rarity === 'SR') return SR[id] ?? { k: 'cond', c: 'stage3', n: 100 };
  return SSR[id] ?? { k: 'retest', stage: 4, count: 100 };
}

const DECK_NAMES: Record<string, string> = { english: '英単語', chemistry: '化学', kobun: '古文', math: '数学', physics: '物理' };
const deckName = (id = '') => DECK_NAMES[id] ?? id;

const sum = (a: number[] | undefined, from: number) => (a ?? []).slice(from).reduce((x, y) => x + (Number(y) || 0), 0);

/** 条件の今の値 */
export function unlockValue(u: Unlock, p: ProgressSnapshot, d: DojoTotals): number {
  switch (u.k) {
    case 'free':
      return 1;
    case 'stamp':
      return 0;
    case 'retest':
      return sum(p.stages, u.stage);
    case 'cond':
      switch (u.c) {
        case 'stage1':
          return sum(p.stages, 1);
        case 'stage2':
          return sum(p.stages, 2);
        case 'stage3':
          return sum(p.stages, 3);
        case 'deckStage1':
          return sum(p.byDeck[u.deck ?? ''], 1);
        case 'deckStage3':
          return sum(p.byDeck[u.deck ?? ''], 3);
        case 'famAt4':
          return p.familiesAt4[u.deck ?? ''] ?? 0;
        case 'famAt4All':
          return Object.values(p.familiesAt4).reduce((a, b) => a + (Number(b) || 0), 0);
        case 'weakCleared':
          return p.weakCleared;
        case 'typedOk':
          return p.typedOk;
        case 'reviews':
          return p.reviews;
        case 'dojoFirm':
          return d.firm;
        case 'dojoReview':
          return d.reviewCorrect;
        case 'decks':
          return Object.values(p.byDeck).filter((a) => sum(a, 3) >= DECKS_PER).length;
      }
  }
}

/** 条件の目標の数 */
export function unlockGoal(u: Unlock): number {
  return u.k === 'stamp' ? u.cost : u.k === 'cond' ? u.n : u.k === 'retest' ? u.count : 1;
}

/** 条件の説明（数字の進み具合は別に出す） */
export function unlockLabel(u: Unlock): string {
  switch (u.k) {
    case 'free':
      return '最初から持っている';
    case 'stamp':
      return `スタンプ ${u.cost} 個で交換`;
    case 'retest':
      return u.stage === 4 ? `7 日後の再テストに合格した牌が ${u.count} 枚` : `21 日後の再テストまで届いた牌が ${u.count} 枚`;
    case 'cond': {
      const n = u.n;
      const dk = deckName(u.deck);
      switch (u.c) {
        case 'stage1':
          return `段階 1 以上の牌が ${n} 枚`;
        case 'stage2':
          return `翌日の再テストに合格した牌（段階 2 以上）が ${n} 枚`;
        case 'stage3':
          return `段階 3 以上の牌が ${n} 枚`;
        case 'deckStage1':
          return `${dk}で段階 1 以上の牌が ${n} 枚`;
        case 'deckStage3':
          return `${dk}で段階 3 以上の牌が ${n} 枚`;
        case 'famAt4':
          return `${dk}で全員が段階 4 以上の組が ${n} つ`;
        case 'famAt4All':
          return `全員が段階 4 以上の組が合わせて ${n} つ`;
        case 'weakCleared':
          return `苦手を ${n} 枚克服する（段階 3 以上）`;
        case 'typedOk':
          return `綴りの問題に ${n} 回正解`;
        case 'reviews':
          return `期限の来た牌を ${n} 回復習`;
        case 'dojoFirm':
          return `単語道場で定着した語が ${n} 語`;
        case 'dojoReview':
          return `単語道場の復習で ${n} 回正解`;
        case 'decks':
          return `段階 3 以上が ${DECKS_PER} 枚あるデッキが ${n} つ`;
      }
    }
  }
}
