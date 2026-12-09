// 暗記（特訓）の接続口。この export の名前と型は変えないこと。中身は study 担当が実装する。
import type { ReactElement } from 'react';
import type { DeckKey } from '../data/decks';

/** 特訓の画面 */
export function Drill(props: { deckKey: DeckKey; onExit: () => void }): ReactElement | null {
  void props;
  return null;
}

/** 組ごとの習熟度（0〜1）。教科書とホームで使う。 */
export function mastery(deckId: string, familyId: string): number {
  void deckId;
  void familyId;
  return 0;
}

/** 今日やるべき復習の数 */
export function dueCount(deckId: string): number {
  void deckId;
  return 0;
}
