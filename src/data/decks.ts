import type { Deck, FamilyDef } from '../engine/types';
import { chemistry } from './chemistry';
import englishData from './english.json';
import { kobun } from './kobun';
import { math } from './math';
import { physics } from './physics';

const englishFamilies = englishData.families as FamilyDef[];

export const english: Deck = { id: 'english', name: '英単語', prompt: 'この語の意味は？', families: englishFamilies, typed: true };

const HARD = new Set(['B2', 'C1', 'C2']);
const hardFamilies = englishFamilies
  .map((f) => ({ ...f, members: f.members.filter((m) => HARD.has(m.lv ?? '')) }))
  .filter((f) => f.members.length >= 4);
const hardIds = new Set(hardFamilies.map((f) => f.id));
/** B2 以上の語だけを残した英単語（4 語以上残る組だけ） */
export const englishHard: Deck = {
  id: 'english',
  name: '英単語（B2 以上）',
  prompt: english.prompt,
  typed: true,
  families: hardFamilies.map((f) => ({ ...f, related: (f.related ?? []).filter((r) => hardIds.has(r)) })),
};

const kyodaiFamilies = englishFamilies.filter((f) => f.id.startsWith('京:'));
const kyodaiIds = new Set(kyodaiFamilies.map((f) => f.id));
/** 単語道場で「京大」タグが付いた語だけ。意味の近い語で組にしてある */
export const englishKyodai: Deck = {
  id: 'english',
  name: '英単語（京大）',
  prompt: english.prompt,
  typed: true,
  families: kyodaiFamilies.map((f) => ({ ...f, related: (f.related ?? []).filter((r) => kyodaiIds.has(r)) })),
};

export const decks = { english, englishKyodai, englishHard, chemistry, kobun, math, physics };
export type DeckKey = keyof typeof decks;
