// ガチャの抽選。画面とは分けて、乱数を渡せるようにしておく。
import type { Rarity } from './index';
import { settle } from './economy';
import { DEFAULT_IDS, SKINS, type SkinDef } from './skins';
import { current, draft } from './store';

export const PRICE1 = 100;
export const PRICE10 = 900;
export const PITY = 60;
/** 排出率（画面に出す数字と同じもの） */
export const RATES: Record<Rarity, number> = { N: 0.52, R: 0.31, SR: 0.13, SSR: 0.04 };
/** 被ったときに返すコイン */
export const REFUND: Record<Rarity, number> = { N: 10, R: 25, SR: 60, SSR: 200 };
/** 持っていないスキンの出やすさ（同じレア度の中での重み） */
export const NEW_WEIGHT = 3;
/** SSR のとき「R の色 → SSR に昇格」の演出が入る確率 */
export const PROMO_RATE = 0.35;

export interface PullBatch {
  results: PullResult[];
  /** 新しく達成した実績の名前（開封のあとに知らせる） */
  achievements: string[];
}

export interface PullResult {
  skin: SkinDef;
  isNew: boolean;
  refund: number;
  /** 昇格演出のとき、最初に見せるレア度 */
  fake?: Rarity;
  /** 天井で出た */
  pity?: boolean;
}

export const POOL = SKINS.filter((s) => !DEFAULT_IDS.has(s.id));

function rollRarity(rand: () => number, floor: Rarity = 'N'): Rarity {
  const order: Rarity[] = ['N', 'R', 'SR', 'SSR'];
  const allowed = order.slice(order.indexOf(floor));
  const total = allowed.reduce((a, r) => a + RATES[r], 0);
  let x = rand() * total;
  for (const r of allowed) if ((x -= RATES[r]) < 0) return r;
  return allowed[allowed.length - 1];
}

function pick(rarity: Rarity, owned: Set<string>, rand: () => number): SkinDef {
  const pool = POOL.filter((s) => s.rarity === rarity);
  const w = pool.map((s) => (owned.has(s.id) ? 1 : NEW_WEIGHT));
  let x = rand() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < pool.length; i++) if ((x -= w[i]) < 0) return pool[i];
  return pool[pool.length - 1];
}

/** n 回まわす。コインが足りなければ null。結果はその場で保存する */
export function pull(n: 1 | 10, rand: () => number = Math.random): PullBatch | null {
  const price = n === 10 ? PRICE10 : PRICE1;
  if (current().coins < price) return null;
  const s = draft();
  s.coins -= price;
  s.ext.coinsSpent = (s.ext.coinsSpent ?? 0) + price;
  const owned = new Set(s.owned);
  const out: PullResult[] = [];
  let refund = 0;
  for (let i = 0; i < n; i++) {
    s.pity += 1;
    const atPity = s.pity >= PITY;
    const needR = n === 10 && i === n - 1 && out.every((r) => r.skin.rarity === 'N');
    const rarity = atPity ? 'SSR' : rollRarity(rand, needR ? 'R' : 'N');
    if (rarity === 'SSR') {
      s.pity = 0;
      s.ext.ssr = (s.ext.ssr ?? 0) + 1;
    }
    const skin = pick(rarity, owned, rand);
    const isNew = !owned.has(skin.id);
    owned.add(skin.id);
    const back = isNew ? 0 : REFUND[rarity];
    refund += back;
    out.push({ skin, isNew, refund: back, fake: rarity === 'SSR' && rand() < PROMO_RATE ? 'R' : undefined, pity: atPity || undefined });
  }
  s.owned = [...owned];
  s.ext.pulls = (s.ext.pulls ?? 0) + n;
  // 実績の知らせは開封のあとに出したいので、ここでは静かに
  return { results: out, achievements: settle(s, refund, 0, true).achievements };
}

export function untilPity(): number {
  return PITY - current().pity;
}
