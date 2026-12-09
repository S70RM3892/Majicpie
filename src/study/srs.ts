// 間隔反復（Leitner 方式）の純粋な処理。保存や画面は持たない。

/** 牌 1 つの覚え具合。s=段階 0〜5、d=次に出す時刻（ms）、n=出題回数、l=誤答で戻った回数、m=これまでの最高段階 */
export interface Card {
  s: number;
  d: number;
  n: number;
  l: number;
  m?: number;
}

export type Cards = Record<string, Card>;

export const MAX_STAGE = 5;
const MIN = 60_000;
const DAY = 24 * 60 * MIN;
/** 段階ごとの次の出題までの間隔: 0 分 / 10 分 / 1 日 / 3 日 / 7 日 / 21 日 */
export const INTERVALS = [0, 10 * MIN, DAY, 3 * DAY, 7 * DAY, 21 * DAY];
export const INTERVAL_LABELS = ['すぐ', '10 分後', '明日', '3 日後', '1 週間後', '3 週間後'];

/** 正解で 1 段上げて間隔を伸ばし、誤答で段階 0（すぐ再出題）に戻す */
export function review(card: Card | undefined, ok: boolean, now: number): Card {
  const prev = card ?? { s: 0, d: now, n: 0, l: 0 };
  const s = ok ? Math.min(MAX_STAGE, prev.s + 1) : 0;
  return { s, d: now + INTERVALS[s], n: prev.n + 1, l: prev.l + (ok || prev.n === 0 ? 0 : 1) };
}

/** 採点の結果。paid=段階上げのごほうびを払う、reviewed=期限の来た牌の復習として数える */
export interface Graded {
  card: Card;
  from: number;
  to: number;
  wasDue: boolean;
  paid: boolean;
  reviewed: boolean;
}

/**
 * 採点の決まり。段階が上がるのは期限が来た牌か新しい牌に正解したときだけで、
 * 期限前の正解は段階も期限も変えない（連打で稼げない）。誤答はいつでも段階 0。
 * ごほうびは「これまでの最高段階を超えた」か「1 日以上あけて思い出せた（段階 2 以上から上がった）」ときだけ払う。
 * 誤答 → すぐ正解、を繰り返して稼げないようにするため。
 */
export function grade(card: Card | undefined, ok: boolean, now: number): Graded {
  const from = card?.s ?? 0;
  const wasDue = isDue(card, now);
  const high = card ? (card.m ?? card.s) : 0;
  let next: Card;
  if (!ok || !card || wasDue) next = { ...review(card, ok, now), m: high };
  else next = { ...card, n: card.n + 1 };
  const to = next.s;
  next.m = Math.max(high, to);
  return { card: next, from, to, wasDue, paid: to > from && (to > high || from >= 2), reviewed: wasDue && from >= 1 };
}

export function isDue(card: Card | undefined, at: number): boolean {
  return !!card && card.d <= at;
}

/** その日の終わり（端末の時刻で 23:59:59.999） */
export function endOfDay(now: number): number {
  const t = new Date(now);
  t.setHours(23, 59, 59, 999);
  return t.getTime();
}

/** 今日のうちに期限が来る牌の数 */
export function countDue(faces: Iterable<string>, cards: Cards, now: number): number {
  const end = endOfDay(now);
  let n = 0;
  for (const f of new Set(faces)) if (isDue(cards[f], end)) n++;
  return n;
}

/** 段階の平均を 0〜1 で。まだ見ていない牌は 0 */
export function masteryOf(faces: string[], cards: Cards): number {
  const uniq = [...new Set(faces)];
  if (!uniq.length) return 0;
  return uniq.reduce((a, f) => a + (cards[f]?.s ?? 0), 0) / (uniq.length * MAX_STAGE);
}

/**
 * 1 回の特訓で出す牌の順番。期限が来た牌（古い順）→ 対局で間違えた牌 → まだ見ていない牌。
 * limit=0 は「今日の期限の分ぜんぶ」。足りなければ、次に期限が近い牌で埋める。
 * faces は出題の候補（組ごとに並んでいる想定）。新しい牌は組のまとまりを崩さずに取る。
 */
export function planSession(faces: string[], cards: Cards, weak: Set<string>, now: number, limit: number): string[] {
  const uniq = [...new Set(faces)];
  const byDue = (a: string, b: string) => cards[a].d - cards[b].d || cards[a].s - cards[b].s;
  if (limit <= 0) {
    const end = endOfDay(now);
    return uniq.filter((f) => isDue(cards[f], end)).sort(byDue);
  }
  const out: string[] = [];
  const taken = new Set<string>();
  const take = (list: string[]) => {
    for (const f of list) {
      if (out.length >= limit) return;
      if (taken.has(f)) continue;
      taken.add(f);
      out.push(f);
    }
  };
  take(uniq.filter((f) => isDue(cards[f], now)).sort(byDue));
  take(uniq.filter((f) => weak.has(f)));
  take(uniq.filter((f) => !cards[f]));
  take(uniq.filter((f) => cards[f]).sort(byDue));
  return out;
}

/** 誤答した牌は、この数だけ別の問題を挟んでから出し直す */
export const RETRY_GAP = 3;
/** 1 回の特訓で同じ牌を出し直す上限 */
export const RETRY_MAX = 3;

export interface Retry {
  face: string;
  /** 解いた問題の数がこれ以上になったら出す */
  after: number;
}

/**
 * 次に出す牌。間を置いた「もう一度」→ 新しい牌 → 残った「もう一度」の順。
 * 返す値: 出す牌と、取り出したあとの列。何も無ければ null。
 */
export function pickNext(fresh: string[], retry: Retry[], answered: number): { face: string; retry: boolean; fresh: string[]; rest: Retry[] } | null {
  const sorted = [...retry].sort((a, b) => a.after - b.after);
  if (sorted.length && (sorted[0].after <= answered || !fresh.length)) return { face: sorted[0].face, retry: true, fresh, rest: sorted.slice(1) };
  if (fresh.length) return { face: fresh[0], retry: false, fresh: fresh.slice(1), rest: sorted };
  return null;
}

/** 復習の予定を「いつ」ごとに数える（結果の画面用） */
export function scheduleSummary(faces: string[], cards: Cards): { label: string; n: number }[] {
  const counts = INTERVAL_LABELS.map((label) => ({ label, n: 0 }));
  for (const f of new Set(faces)) {
    const c = cards[f];
    if (c) counts[c.s].n++;
  }
  return counts.filter((c) => c.n > 0);
}
