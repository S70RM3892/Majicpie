// 育成・ごほうび・スキン・ガチャの接続口。この export の名前と型は変えないこと。
// 中身は meta 担当が実装する。今は何もしない空実装。
import type { ReactElement } from 'react';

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
  xp: number;
  level: number;
  owned: string[];
  equipped: Record<SkinSlot, string>;
  /** 連続ログイン日数 */
  loginStreak: number;
  /** 累計の記録（ランキングにも使う） */
  counters: { quizOk: number; quizNg: number; bestStreak: number; games: number; wins: number; bestTotal: number; bestYaku: string; yakuman: number; drills: number };
  achievements: string[];
}

export type RewardEvent =
  | { t: 'quiz'; ok: boolean; streak: number }
  | { t: 'round'; won: boolean; total: number; yaku: string[]; tier: number }
  | { t: 'game'; rank: number; players: number; online: boolean }
  | { t: 'drill'; correct: number; total: number }
  | { t: 'daily' };

export interface RewardResult {
  coins: number;
  xp: number;
  levelUp: number | null;
  /** 新しく達成した実績の名前 */
  achievements: string[];
}

export function getMeta(): MetaState {
  return { coins: 0, xp: 0, level: 1, owned: [], equipped: { tile: '', table: '', world: '', cutin: '', fx: '', frame: '' }, loginStreak: 0, counters: { quizOk: 0, quizNg: 0, bestStreak: 0, games: 0, wins: 0, bestTotal: 0, bestYaku: '', yakuman: 0, drills: 0 }, achievements: [] };
}

export function useMeta(): MetaState {
  return getMeta();
}

/** 出来事に応じてコイン・経験値・実績を与える。演出（fx）もこの中で出してよい。 */
export function reward(ev: RewardEvent): RewardResult {
  void ev;
  return { coins: 0, xp: 0, levelUp: null, achievements: [] };
}

/** 装備中のスキンを画面に反映する（CSS 変数を :root に書く）。起動時と装備の変更時に呼ぶ。 */
export function applySkins(): void {}

/** ホーム上部の小さな表示（レベル・経験値・コイン） */
export function CoinBar(): ReactElement | null {
  return null;
}

/** ガチャの画面 */
export function Gacha(props: { onExit: () => void }): ReactElement | null {
  void props;
  return null;
}

/** スキンの着せ替えの画面 */
export function Locker(props: { onExit: () => void }): ReactElement | null {
  void props;
  return null;
}

/** 実績と記録の画面 */
export function Records(props: { onExit: () => void }): ReactElement | null {
  void props;
  return null;
}
