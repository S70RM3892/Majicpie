// 暗記（特訓）の接続口。この export の名前と型は変えないこと。
import { decks } from '../data/decks';
import type { Deck } from '../engine/types';
import type { ProgressSnapshot } from '../meta';
import { dueFacesOf, progressOf } from './progress';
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

// ── 第 3 版で足した export ──

/** 採点の入口。対局（'game'）・特訓（'drill'）・綴り（'typed'）の正誤はすべてここを通す。stats.record も中で呼ぶ */
export { answerCard, todayMisses, exportStudy, importStudy, type AnswerSource } from './progress';
export { judgeTyped } from './questions';

/** 覚え具合の集計（スキンの解放条件に使う。meta の setProgressSource に渡す） */
export function progress(): ProgressSnapshot {
  return progressOf(Object.values(decks));
}

/** 今日のうちに期限が来る牌（期限の早い順） */
export function dueFaces(deckId: string): string[] {
  const deck = deckById(deckId);
  return deck ? dueFacesOf(deck) : [];
}
