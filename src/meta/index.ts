// 育成・ごほうび・スキン・ガチャの接続口。この export の名前と型は変えないこと。
import type { ReactElement } from 'react';
import './meta.css';
import { reward as giveReward } from './economy';
import { applySkins as apply, current, useMetaSave } from './store';
import { CoinBar as Bar } from './CoinBar';
import { Gacha as GachaScreen } from './Gacha';
import { Locker as LockerScreen } from './Locker';
import { Records as RecordsScreen } from './Records';

export type SkinSlot = 'tile' | 'table' | 'world' | 'cutin' | 'fx' | 'frame';
export type Rarity = 'N' | 'R' | 'SR' | 'SSR';

export interface Skin {
  id: string;
  slot: SkinSlot;
  name: string;
  rarity: Rarity;
  /** 一言の説明 */
  desc: string;
}

export interface MetaState {
  coins: number;
  /** 定着スタンプ（スキンと交換する）。段階が上がったときだけ増える */
  stamps?: number;
  xp: number;
  level: number;
  owned: string[];
  equipped: Record<SkinSlot, string>;
  /** 連続ログイン日数 */
  loginStreak: number;
  /** 累計の記録（ランキングにも使う） */
  counters: { quizOk: number; quizNg: number; bestStreak: number; games: number; wins: number; bestTotal: number; bestYaku: string; yakuman: number; drills: number };
  /** 達成した実績の id（名前は ACHIEVEMENTS から引く） */
  achievements: string[];
}

export type RewardEvent =
  | { t: 'quiz'; ok: boolean; streak: number }
  | { t: 'round'; won: boolean; total: number; yaku: string[]; tier: number }
  | { t: 'game'; rank: number; players: number; online: boolean }
  | { t: 'drill'; correct: number; total: number }
  | { t: 'daily' }
  /** 牌の段階が上がった（期限の来た牌か新しい牌に正解した）。スタンプの元 */
  | { t: 'stage'; deckId: string; face: string; from: number; to: number }
  /** 期限の来た牌を 1 枚復習した（正誤を問わない）。20 枚ごとに箱が 1 つ開く */
  | { t: 'review' }
  /** 単語道場の累計（復習の正答数・定着した語数）。前回からの増分でスタンプを与える */
  | { t: 'dojo'; reviewCorrect: number; firm: number };

/** 覚え具合の集計。スキンの解放条件に使う。統合側が setProgressSource で渡す */
export interface ProgressSnapshot {
  /** 全デッキの、段階 0〜5 ごとの牌の数 */
  stages: number[];
  /** デッキ id ごとの、段階 0〜5 ごとの牌の数 */
  byDeck: Record<string, number[]>;
  /** 全部の牌が段階 4 以上の組の数（デッキ id ごと） */
  familiesAt4: Record<string, number>;
  /** 苦手だった牌を段階 3 以上にした数 */
  weakCleared: number;
  /** 綴りを打つ問題の正解数 */
  typedOk: number;
  /** 期限の来た牌を復習した累計 */
  reviews: number;
}

export interface RewardResult {
  /** 第 3 版から常に 0（コインは廃止） */
  coins: number;
  /** 増えた定着スタンプ */
  stamps?: number;
  xp: number;
  levelUp: number | null;
  /** 新しく達成した実績の名前 */
  achievements: string[];
}

export function getMeta(): MetaState {
  return current();
}

export function useMeta(): MetaState {
  return useMetaSave();
}

/** 出来事に応じて経験値・記録・実績を与える。スタンプは stage / dojo だけ（箱は openChest）。演出（fx）もこの中で出す。 */
export function reward(ev: RewardEvent): RewardResult {
  const res = giveReward(ev);
  rewardListeners.forEach((f) => f(ev, res));
  return res;
}

const rewardListeners = new Set<(ev: RewardEvent, res: RewardResult) => void>();
/** ごほうびが出るたびに呼ぶ関数を足す（週間リーグの集計に使う）。返り値で外す */
export function onReward(f: (ev: RewardEvent, res: RewardResult) => void): () => void {
  rewardListeners.add(f);
  return () => rewardListeners.delete(f);
}

/** 装備中のスキンを画面に反映する（CSS 変数を :root に書く）。起動時と装備の変更時に呼ぶ。 */
export function applySkins(): void {
  apply();
}

/** ホーム上部の小さな表示（レベル・経験値・スタンプ） */
export const CoinBar: () => ReactElement | null = Bar;

/** ごほうびの画面（箱・交換所・条件つきスキン）。名前は昔のガチャのまま */
export const Gacha: (props: { onExit: () => void }) => ReactElement | null = GachaScreen;

/** スキンの着せ替えの画面 */
export const Locker: (props: { onExit: () => void }) => ReactElement | null = LockerScreen;

/** 実績と記録の画面 */
export const Records: (props: { onExit: () => void }) => ReactElement | null = RecordsScreen;

// ── 足した export ──
export { MetaToasts } from './CoinBar';
export { useMetaSave, equip, type MetaSave } from './store';
export { SKINS, SLOTS, SLOT_NAMES, DEFAULTS, skinVars, type SkinDef } from './skins';
export { ACHIEVEMENTS } from './achievements';
export { SkinPreview } from './Preview';
export { xpNeed } from './economy';

// ── 第 3 版: 定着スタンプとスキンの解放 ──
export { setProgressSource, unlockState, buy, claimable, openChest, chestState, CHEST_SEQ, type UnlockState, type ChestState, type ChestResult } from './rewards';
export { exportMeta, importMeta } from './sync';
export { COND_KINDS, unlockLabel, type Unlock, type CondKind } from './unlocks';

// 読み込んだ時点で一度反映しておく（統合側の applySkins() 呼び出しより前の一瞬も既定以外の色になるように）
apply();
