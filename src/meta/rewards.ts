// スタンプで交換・条件つきスキンの受け取り・復習の箱。確率は使わない。
import type { ProgressSnapshot } from './index';
import { REVIEWS_PER_CHEST, settle } from './economy';
import { BY_ID, SKINS, type SkinDef } from './skins';
import { current, draft, spendStamps } from './store';
import { unlockGoal, unlockLabel, unlockValue, type DojoTotals } from './unlocks';

// ── 覚え具合の出どころ（統合側が study の progress を渡す） ──
const EMPTY: ProgressSnapshot = { stages: [0, 0, 0, 0, 0, 0], byDeck: {}, familiesAt4: {}, weakCleared: 0, typedOk: 0, reviews: 0 };
let source: (() => ProgressSnapshot) | null = null;

export function setProgressSource(fn: () => ProgressSnapshot): void {
  source = fn;
}

/** 今の覚え具合。未設定・壊れた値は 0 として扱う */
export function progressNow(): ProgressSnapshot {
  if (!source) return EMPTY;
  try {
    const p = source();
    const n = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
    return {
      stages: Array.isArray(p?.stages) ? p.stages.map(n) : EMPTY.stages,
      byDeck: p?.byDeck && typeof p.byDeck === 'object' ? p.byDeck : {},
      familiesAt4: p?.familiesAt4 && typeof p.familiesAt4 === 'object' ? p.familiesAt4 : {},
      weakCleared: n(p?.weakCleared),
      typedOk: n(p?.typedOk),
      reviews: n(p?.reviews),
    };
  } catch {
    return EMPTY;
  }
}

export function dojoTotals(): DojoTotals {
  const e = current().ext;
  return { reviewCorrect: e.dojoRC ?? 0, firm: e.dojoFirm ?? 0 };
}

// ── 解放の状態 ──
export interface UnlockState {
  owned: boolean;
  /** 今すぐ交換 / 受け取りができる */
  can: boolean;
  /** 0〜1 */
  progress: number;
  /** 画面に出す説明（数字の進み具合つき） */
  text: string;
}

export function unlockState(id: string): UnlockState {
  const skin = BY_ID.get(id);
  if (!skin) return { owned: false, can: false, progress: 0, text: '' };
  const s = current();
  const owned = s.owned.includes(id);
  const u = skin.unlock;
  const goal = unlockGoal(u);
  if (u.k === 'free') return { owned: true, can: false, progress: 1, text: unlockLabel(u) };
  if (u.k === 'stamp') {
    const have = s.stamps ?? 0;
    return { owned, can: !owned && have >= goal, progress: owned ? 1 : Math.min(1, have / goal), text: unlockLabel(u) };
  }
  const v = unlockValue(u, progressNow(), dojoTotals());
  return {
    owned,
    can: !owned && v >= goal,
    progress: owned ? 1 : Math.min(1, v / goal),
    text: `${unlockLabel(u)}（${Math.min(v, goal).toLocaleString()} / ${goal.toLocaleString()}）`,
  };
}

/** 条件を満たしていて、まだ受け取っていない SR / SSR の id */
export function claimable(): string[] {
  return SKINS.filter((k) => (k.unlock.k === 'cond' || k.unlock.k === 'retest') && unlockState(k.id).can).map((k) => k.id);
}

/**
 * スタンプで交換する（N / R）か、条件を満たした SR / SSR を受け取る。できなければ false。
 * 演出は画面側が出す（受け取りの舞台があるので）。
 */
export function buy(id: string): boolean {
  const skin = BY_ID.get(id);
  if (!skin) return false;
  const st = unlockState(id);
  if (!st.can) return false;
  const d = draft();
  if (skin.unlock.k === 'stamp' && !spendStamps(d, skin.unlock.cost)) return false;
  d.owned.push(id);
  settle(d, 0, 0);
  return true;
}

// ── 復習の箱 ──
/** 箱の中身は決まった順番で回る（確率は使わない）。skin は「まだ持っていない N を 1 つ」 */
export const CHEST_SEQ: { stamps: number; skin?: true }[] = [
  { stamps: 3 },
  { stamps: 2 },
  { stamps: 4 },
  { stamps: 2, skin: true },
  { stamps: 5 },
  { stamps: 3 },
  { stamps: 2 },
  { stamps: 4 },
  { stamps: 2, skin: true },
  { stamps: 5 },
  { stamps: 3 },
  { stamps: 4 },
];
/** N を全部持っているときに、スキンの代わりに足すスタンプ */
export const CHEST_SKIN_STAMPS = 4;

export interface ChestState {
  /** 開けられる箱の数 */
  ready: number;
  /** 開けた箱の数 */
  opened: number;
  /** 次の箱まであと何回の復習 */
  toNext: number;
}

export function chestState(): ChestState {
  const e = current().ext;
  const reviews = e.reviews ?? 0;
  return {
    ready: Math.max(0, (e.chests ?? 0) - (e.chestIdx ?? 0)),
    opened: e.chestIdx ?? 0,
    toNext: REVIEWS_PER_CHEST - (reviews % REVIEWS_PER_CHEST),
  };
}

export interface ChestResult {
  /** 何個目の箱か（0 から） */
  idx: number;
  stamps: number;
  skin?: SkinDef;
}

const chestSkin = (owned: Set<string>) => SKINS.find((k) => k.rarity === 'N' && k.unlock.k === 'stamp' && !owned.has(k.id));

/** 箱を 1 つ開ける。無ければ null */
export function openChest(): ChestResult | null {
  if (chestState().ready <= 0) return null;
  const d = draft();
  const idx = d.ext.chestIdx ?? 0;
  const item = CHEST_SEQ[idx % CHEST_SEQ.length];
  let stamps = item.stamps;
  let skin: SkinDef | undefined;
  if (item.skin) {
    skin = chestSkin(new Set(d.owned));
    if (skin) d.owned.push(skin.id);
    else stamps += CHEST_SKIN_STAMPS;
  }
  d.ext.chestIdx = idx + 1;
  settle(d, stamps, 0, true);
  return { idx, stamps, skin };
}
