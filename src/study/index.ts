// 暗記（特訓）の接続口。この export の名前と型は変えないこと。
import { decks } from '../data/decks';
import type { Deck } from '../engine/types';
import { countDue, masteryOf } from './srs';
import { cardsOf } from './store';
import './study.css';

/** 特訓の画面。families（組の id）を渡すと、その組の牌だけで特訓する */
export { Drill, Meter, Pips } from './Drill';
export { masteryOf } from './srs';
export { cardsOf } from './store';

/** id からデッキを引く。英単語は B2 以上の版も同じ id なので、全部入りの方を使う */
function deckById(deckId: string): Deck | undefined {
  return Object.values(decks).find((d) => d.id === deckId);
}

/** 組ごとの習熟度（0〜1）。教科書とホームで使う。 */
export function mastery(deckId: string, familyId: string): number {
  const fam = deckById(deckId)?.families.find((f) => f.id === familyId);
  return fam ? masteryOf(fam.members.map((m) => m.face), cardsOf(deckId)) : 0;
}

/** 今日やるべき復習の数 */
export function dueCount(deckId: string): number {
  const deck = deckById(deckId);
  if (!deck) return 0;
  return countDue(deck.families.flatMap((f) => f.members.map((m) => m.face)), cardsOf(deckId), Date.now());
}
