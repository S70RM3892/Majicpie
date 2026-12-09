// 採点の入口と、覚え具合の集計・同期。特訓も対局も綴りの問題も、正誤はすべて answerCard を通す。
import type { Deck } from '../engine/types';
import { reward, type ProgressSnapshot } from '../meta';
import { exportStats, mergeStats, recOf, record } from '../stats';
import { MAX_STAGE, endOfDay, grade, isDue, type Card, type Cards } from './srs';
import { allCards, cardsOf, replaceCards, saveCard } from './store';

export type AnswerSource = 'drill' | 'game' | 'typed';

/** majicpie.srs.v1 とは別に数えるもの。日付の変わる記録（misses / typedToday）は day の日だけ有効 */
interface Tally {
  typedOk: number;
  reviews: number;
  /** 苦手だった牌のうち段階 3 以上にした牌（デッキ id ごと） */
  cleared: Record<string, string[]>;
  day: string;
  misses: Record<string, string[]>;
  /** 今日すでに綴りの正解を数えた牌（同じ語の打ち直しで稼げないように） */
  typedToday: Record<string, string[]>;
}

const KEY = 'majicpie.study.v2';
let cache: Tally | null = null;

/** 端末の時刻での日付（YYYY-MM-DD） */
export function dayKey(now: number): string {
  const t = new Date(now);
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
}

function blank(day: string): Tally {
  return { typedOk: 0, reviews: 0, cleared: {}, day, misses: {}, typedToday: {} };
}

function lists(v: unknown): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  if (!v || typeof v !== 'object') return out;
  for (const [k, list] of Object.entries(v as Record<string, unknown>)) if (Array.isArray(list)) out[k] = list.filter((x): x is string => typeof x === 'string');
  return out;
}

function count(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

/** 読めない形でも落ちないように、項目ごとに確かめて取り込む */
function parseTally(raw: unknown, day: string): Tally {
  if (!raw || typeof raw !== 'object') return blank(day);
  const r = raw as Partial<Record<keyof Tally, unknown>>;
  return {
    typedOk: count(r.typedOk),
    reviews: count(r.reviews),
    cleared: lists(r.cleared),
    day: typeof r.day === 'string' ? r.day : day,
    misses: lists(r.misses),
    typedToday: lists(r.typedToday),
  };
}

function tally(now: number): Tally {
  const day = dayKey(now);
  if (!cache) {
    try {
      cache = parseTally(JSON.parse(localStorage.getItem(KEY) ?? 'null'), day);
    } catch {
      cache = blank(day);
    }
  }
  if (cache.day !== day) cache = { ...cache, day, misses: {}, typedToday: {} };
  return cache;
}

function saveTally(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {
    // 保存できなくても続けられる
  }
}

function addTo(map: Record<string, string[]>, deckId: string, face: string): boolean {
  const list = (map[deckId] ??= []);
  if (list.includes(face)) return false;
  list.push(face);
  return true;
}

/**
 * 採点の入口。段階を進め（期限前の正解では進めない）、正誤の記録・今日の誤答・ごほうびまでをまとめて行う。
 * 対局のクイズは source='game'、特訓の 4 択などは 'drill'、綴りを打つ問題は 'typed'。
 */
export function answerCard(deckId: string, face: string, ok: boolean, source: AnswerSource, now = Date.now()): { from: number; to: number; wasDue: boolean } {
  const g = grade(cardsOf(deckId)[face], ok, now);
  const wasWeak = (recOf(deckId, face)?.ng ?? 0) > 0;
  saveCard(deckId, face, g.card);
  record(deckId, face, ok);
  const t = tally(now);
  if (!ok) addTo(t.misses, deckId, face);
  if (ok && source === 'typed' && addTo(t.typedToday, deckId, face)) t.typedOk++;
  if (ok && wasWeak && g.from < 3 && g.to >= 3) addTo(t.cleared, deckId, face);
  if (g.reviewed) t.reviews++;
  saveTally();
  if (g.paid) reward({ t: 'stage', deckId, face, from: g.from, to: g.to });
  if (g.reviewed) reward({ t: 'review' });
  return { from: g.from, to: g.to, wasDue: g.wasDue };
}

/** 今日まちがえた牌（間違えた順）。日付が変わったら空 */
export function todayMisses(deckId: string, now = Date.now()): string[] {
  return [...(tally(now).misses[deckId] ?? [])];
}

/** 今日のうちに期限が来る牌（期限の早い順） */
export function dueFacesOf(deck: Deck, now = Date.now()): string[] {
  const cards = cardsOf(deck.id);
  const end = endOfDay(now);
  const faces = [...new Set(deck.families.flatMap((f) => f.members.map((m) => m.face)))];
  return faces.filter((f) => isDue(cards[f], end)).sort((a, b) => cards[a].d - cards[b].d);
}

/** 覚え具合の集計。stages / byDeck は一度でも出題した牌だけを数える（まだ見ていない牌は入れない） */
export function progressOf(deckList: Deck[]): ProgressSnapshot {
  const stages = Array<number>(MAX_STAGE + 1).fill(0);
  const byDeck: Record<string, number[]> = {};
  for (const [deckId, cards] of Object.entries(allCards())) {
    const row = Array<number>(MAX_STAGE + 1).fill(0);
    for (const c of Object.values(cards)) {
      const s = Math.max(0, Math.min(MAX_STAGE, c.s | 0));
      row[s]++;
      stages[s]++;
    }
    byDeck[deckId] = row;
  }
  const familiesAt4: Record<string, number> = {};
  const seen = new Set<string>();
  for (const deck of deckList) {
    // 英単語（B2 以上）は英単語と同じ id の一部なので、先に来た全部入りの方だけを数える
    if (seen.has(deck.id)) continue;
    seen.add(deck.id);
    const cards = cardsOf(deck.id);
    familiesAt4[deck.id] = deck.families.filter((f) => f.members.length > 0 && f.members.every((m) => (cards[m.face]?.s ?? 0) >= 4)).length;
  }
  const t = tally(Date.now());
  const weakCleared = Object.values(t.cleared).reduce((a, l) => a + l.length, 0);
  return { stages, byDeck, familiesAt4, weakCleared, typedOk: t.typedOk, reviews: t.reviews };
}

// ── 端末間の同期 ──

interface StudyDump {
  v: 2;
  srs: Record<string, Cards>;
  stats: Record<string, Record<string, { ok: number; ng: number }>>;
  tally: Tally;
}

export function exportStudy(): string {
  const dump: StudyDump = { v: 2, srs: allCards(), stats: exportStats(), tally: tally(Date.now()) };
  return JSON.stringify(dump);
}

function asCard(v: unknown): Card | null {
  if (!v || typeof v !== 'object') return null;
  const c = v as Partial<Record<keyof Card, unknown>>;
  const s = Number(c.s);
  const d = Number(c.d);
  if (!Number.isInteger(s) || s < 0 || s > MAX_STAGE || !Number.isFinite(d)) return null;
  const m = c.m === undefined ? undefined : Math.min(MAX_STAGE, Math.max(s, count(c.m)));
  return { s, d, n: count(c.n), l: count(c.l), ...(m === undefined ? {} : { m }) };
}

/** 出題回数の多い方を採る。同じなら後に出した（期限が遅い）方 */
export function mergeCard(a: Card | undefined, b: Card): Card {
  if (!a) return b;
  const win = b.n > a.n || (b.n === a.n && b.d > a.d) ? b : a;
  return { ...win, m: Math.max(a.m ?? a.s, b.m ?? b.s) };
}

/** 別の端末の記録（exportStudy の文字列）と合成する。読めないものは無視する */
export function importStudy(json: string): void {
  let raw: Partial<StudyDump>;
  try {
    raw = JSON.parse(json) as Partial<StudyDump>;
  } catch {
    return;
  }
  if (!raw || typeof raw !== 'object') return;
  const mine = allCards();
  const next: Record<string, Cards> = {};
  for (const [deckId, cards] of Object.entries(mine)) next[deckId] = { ...cards };
  if (raw.srs && typeof raw.srs === 'object')
    for (const [deckId, cards] of Object.entries(raw.srs)) {
      if (!cards || typeof cards !== 'object') continue;
      const into = (next[deckId] ??= {});
      for (const [face, v] of Object.entries(cards)) {
        const c = asCard(v);
        if (c) into[face] = mergeCard(into[face], c);
      }
    }
  replaceCards(next);
  mergeStats(raw.stats);
  const now = Date.now();
  const t = tally(now);
  const o = parseTally(raw.tally, t.day);
  t.typedOk = Math.max(t.typedOk, o.typedOk);
  t.reviews = Math.max(t.reviews, o.reviews);
  for (const [deckId, list] of Object.entries(o.cleared)) for (const f of list) addTo(t.cleared, deckId, f);
  // 今日の分だけを合わせる（別の日の誤答は今日の特訓に入れない）
  if (o.day === t.day) {
    for (const [deckId, list] of Object.entries(o.misses)) for (const f of list) addTo(t.misses, deckId, f);
    for (const [deckId, list] of Object.entries(o.typedToday)) for (const f of list) addTo(t.typedToday, deckId, f);
  }
  saveTally();
}

/** 試験用: 読み込み済みの記録を捨てて、次に localStorage から読み直す */
export function resetTallyCache(): void {
  cache = null;
}
