import type { Deck } from './engine/types';

// クイズの正誤を端末（localStorage）に記録し、苦手な牌を含む組を出やすくする。
type Rec = { ok: number; ng: number };
type Store = Record<string, Record<string, Rec>>;
const KEY = 'majicpie.stats.v1';

function load(): Store {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Store;
  } catch {
    return {};
  }
}

function save(store: Store): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(store));
  } catch {
    // 保存できなくても遊べる
  }
}

export function record(deckId: string, face: string, ok: boolean): void {
  const store = load();
  const rec = ((store[deckId] ??= {})[face] ??= { ok: 0, ng: 0 });
  if (ok) rec.ok++;
  else rec.ng++;
  save(store);
}

/** 牌 1 つの正誤の数（まだ無ければ undefined） */
export function recOf(deckId: string, face: string): { ok: number; ng: number } | undefined {
  const r = load()[deckId]?.[face];
  return r ? { ...r } : undefined;
}

/** 記録の全部（端末間の同期用） */
export function exportStats(): Record<string, Record<string, { ok: number; ng: number }>> {
  return load();
}

/** 別の端末の記録と合成する。ok / ng はそれぞれ大きい方を採る */
export function mergeStats(other: unknown): void {
  if (!other || typeof other !== 'object') return;
  const store = load();
  for (const [deckId, recs] of Object.entries(other as Record<string, unknown>)) {
    if (!recs || typeof recs !== 'object') continue;
    const mine = (store[deckId] ??= {});
    for (const [face, r] of Object.entries(recs as Record<string, Partial<Rec>>)) {
      const ok = Number(r?.ok) || 0;
      const ng = Number(r?.ng) || 0;
      const cur = mine[face];
      mine[face] = { ok: Math.max(cur?.ok ?? 0, ok), ng: Math.max(cur?.ng ?? 0, ng) };
    }
  }
  save(store);
}

/** 苦手度: 誤答 1 回は正答 2 回で帳消し */
function debt(r: Rec | undefined): number {
  return r ? Math.max(0, r.ng * 2 - r.ok) : 0;
}

export function weightsFor(deck: Deck): (familyId: string) => number {
  const recs = load()[deck.id] ?? {};
  const w = new Map<string, number>();
  for (const f of deck.families) w.set(f.id, 1 + Math.min(8, 2 * f.members.reduce((a, m) => a + debt(recs[m.face]), 0)));
  return (id) => w.get(id) ?? 1;
}

export interface WeakItem {
  face: string;
  answer: string;
  label: string;
  ng: number;
  ok: number;
}

export function weakItems(deck: Deck, limit = 30): WeakItem[] {
  const recs = load()[deck.id] ?? {};
  const out: (WeakItem & { d: number })[] = [];
  const seen = new Set<string>();
  for (const f of deck.families)
    for (const m of f.members) {
      const d = debt(recs[m.face]);
      if (d > 0 && !seen.has(m.face)) {
        seen.add(m.face);
        out.push({ face: m.face, answer: m.answer, label: f.label, ng: recs[m.face].ng, ok: recs[m.face].ok, d });
      }
    }
  return out.sort((a, b) => b.d - a.d).slice(0, limit);
}

/** 苦手（誤答が正答で帳消しになっていない）牌の表 */
export function weakFaces(deckId: string): Set<string> {
  const recs = load()[deckId] ?? {};
  return new Set(Object.keys(recs).filter((face) => debt(recs[face]) > 0));
}

/** 牌ごとの苦手度（誤答 1 回は正答 2 回で帳消し）。教科書の並べ替えに使う */
export function faceDebts(deckId: string): Map<string, number> {
  const recs = load()[deckId] ?? {};
  return new Map(Object.entries(recs).map(([face, r]) => [face, debt(r)]));
}
