// 単語道場（Kioxia）の学習記録を読む。同じアカウントなので自分の行だけ読める。道場の表には何も書かない。
import { useSyncExternalStore } from 'react';
import type { Deck } from '../engine/types';
import { getClient } from '../online/client';
import { builtinWordId } from './ids';

export const DOJO_URL = 'https://s70rm3892.github.io/Kioxia/';

/** 語ごとのまとめ。d=期限が来ている f=定着している（復習段階で安定度 7 日以上） l=忘れた回数 */
export interface DojoWord {
  d: boolean;
  f: boolean;
  l: number;
}

export interface DojoState {
  /** 最後に読んだ時刻（ms）。まだなら 0 */
  at: number;
  uid: string;
  /** 道場の単語 ID → まとめ */
  words: Record<string, DojoWord>;
  /** 道場で学習を始めた語の数・定着した語の数・期限が来ている語の数 */
  seen: number;
  firm: number;
  due: number;
  /** 道場での復習の正答の累計と、今日の解答数 */
  reviewCorrect: number;
  today: number;
}

const KEY = 'majicpie.dojo.v1';
const EMPTY: DojoState = { at: 0, uid: '', words: {}, seen: 0, firm: 0, due: 0, reviewCorrect: 0, today: 0 };
let state: DojoState | null = null;
const listeners = new Set<() => void>();

function load(): DojoState {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as DojoState | null;
    return raw && typeof raw === 'object' && raw.words ? { ...EMPTY, ...raw } : EMPTY;
  } catch {
    return EMPTY;
  }
}

export function getDojo(): DojoState {
  return (state ??= load());
}

function commit(next: DojoState): void {
  state = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // 保存できなくても、この回は使える
  }
  listeners.forEach((f) => f());
}

export function useDojo(): DojoState {
  return useSyncExternalStore(
    (f) => {
      listeners.add(f);
      return () => listeners.delete(f);
    },
    getDojo,
    getDojo,
  );
}

/** ログアウトした・別の人が入ったときに消す */
export function clearDojo(): void {
  commit(EMPTY);
}

interface Row {
  w: string | null;
  due: number | null;
  st: number | null;
  stab: number | null;
  l: number | null;
  reps: number | null;
}

const PAGE = 1000;
const MAX_PAGES = 40;

/** まとめを作る（純粋。試験用に分けてある） */
export function summarize(rows: Row[], now: number): Pick<DojoState, 'words' | 'seen' | 'firm' | 'due'> {
  const words: Record<string, DojoWord> = {};
  for (const r of rows) {
    if (!r.w || !(r.reps && r.reps > 0)) continue;
    const w = (words[r.w] ??= { d: false, f: false, l: 0 });
    if (typeof r.due === 'number' && r.due <= now) w.d = true;
    if (r.st === 2 && (r.stab ?? 0) >= 7) w.f = true;
    w.l += r.l ?? 0;
  }
  const list = Object.values(words);
  return { words, seen: list.length, firm: list.filter((w) => w.f).length, due: list.filter((w) => w.d).length };
}

let running: Promise<DojoState | null> | null = null;

/** 道場の記録を読み直す。ログインしていなければ null。失敗しても前の値で続ける */
export function syncDojo(uid: string, minGapMs = 5 * 60_000): Promise<DojoState | null> {
  const cur = getDojo();
  if (cur.uid === uid && Date.now() - cur.at < minGapMs) return Promise.resolve(cur);
  return (running ??= pull(uid).finally(() => (running = null)));
}

async function pull(uid: string): Promise<DojoState | null> {
  try {
    const db = getClient();
    const rows: Row[] = [];
    for (let page = 0; page < MAX_PAGES; page++) {
      const { data, error } = await db
        .from('cards')
        .select('w:data->>wordId, due:data->due, st:data->state, stab:data->stability, l:data->lapses, reps:data->reps')
        .eq('user_id', uid)
        .eq('deleted', 0)
        .order('id')
        .range(page * PAGE, page * PAGE + PAGE - 1);
      if (error) throw error;
      rows.push(...((data ?? []) as unknown as Row[]));
      if (!data || data.length < PAGE) break;
    }
    const stats = await db.from('daily_stats').select('day, answers, review_correct').eq('user_id', uid);
    if (stats.error) throw stats.error;
    const d = new Date();
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    let reviewCorrect = 0;
    let answersToday = 0;
    for (const r of (stats.data ?? []) as { day: string; answers: number; review_correct: number }[]) {
      reviewCorrect += r.review_correct ?? 0;
      if (r.day === today) answersToday = r.answers ?? 0;
    }
    const next: DojoState = { at: Date.now(), uid, ...summarize(rows, Date.now()), reviewCorrect, today: answersToday };
    commit(next);
    return next;
  } catch {
    return getDojo().uid === uid ? getDojo() : null;
  }
}

const idCache = new Map<string, string>();
function idOf(face: string): string {
  let id = idCache.get(face);
  if (!id) idCache.set(face, (id = builtinWordId(face)));
  return id;
}

/** 牌（英単語）の道場での状態。道場で学習していなければ undefined */
export function dojoOf(face: string, s: DojoState = getDojo()): DojoWord | undefined {
  return s.words[idOf(face)];
}

/**
 * 組の出やすさ。道場で期限が来ている語・忘れた回数の多い語を含む組ほど出やすくする（対局がそのまま復習になる）。
 * 道場の記録が無い・英単語でないデッキでは 1。
 */
export function dojoWeights(deck: Deck, s: DojoState = getDojo()): (familyId: string) => number {
  if (!deck.typed || !s.seen) return () => 1;
  const w = new Map<string, number>();
  for (const f of deck.families) {
    let x = 0;
    for (const m of f.members) {
      const dw = dojoOf(m.face, s);
      if (!dw) continue;
      if (dw.d) x += 2;
      x += Math.min(3, dw.l);
    }
    w.set(f.id, 1 + Math.min(8, x));
  }
  return (id) => w.get(id) ?? 1;
}

/** デッキの中で、道場で期限が来ている語 */
export function dojoDueFaces(deck: Deck, s: DojoState = getDojo()): string[] {
  if (!deck.typed) return [];
  const out = new Set<string>();
  for (const f of deck.families) for (const m of f.members) if (dojoOf(m.face, s)?.d) out.add(m.face);
  return [...out];
}
