// 特訓の問題づくり（純粋な処理）。誤答の選択肢の考え方は engine/game.ts の makeQuiz と同じ:
// 同じ kind を優先し、自分の組・近い組（related）の牌と、正解と同じ答えは選択肢に入れない。
import type { Deck, FamilyDef, TileDef } from '../engine/types';

export type Format = 'meaning' | 'reverse' | 'family' | 'odd' | 'meld' | 'type';
/** 選択式の 5 種（混合で 1 巡ずつ回す）。綴り（type）は段階 3 以上の牌にだけ別に出す */
export const FORMATS: Format[] = ['meaning', 'reverse', 'family', 'odd', 'meld'];
export const FORMAT_LABELS: Record<Format, string> = {
  meaning: '表 → 意味',
  reverse: '意味 → 表',
  family: '組当て',
  odd: '仲間外れ',
  meld: '面子づくり',
  type: '綴り',
};
/** 綴りの問題を出す段階（これ以上の牌にだけ出す） */
export const TYPE_STAGE = 3;

export type Rng = () => number;

/** 牌 1 枚（どの組の牌として出したか付き） */
export interface Piece {
  face: string;
  fam: string;
  def: TileDef;
}

export type Question =
  | { format: 'meaning' | 'reverse' | 'family'; face: string; fam: string; def: TileDef; ask: string; prompt: string; sub?: string; choices: string[]; correct: number; notes: string[] }
  | { format: 'odd'; face: string; fam: string; def: TileDef; ask: string; pieces: Piece[]; correct: number }
  | { format: 'meld'; face: string; fam: string; def: TileDef; ask: string; pieces: Piece[]; correct: number[] }
  /** 綴りを打つ。prompt=意味、hint=頭文字と文字数、accept=正解にする綴り（同じ意味の別の牌も含む） */
  | { format: 'type'; face: string; fam: string; def: TileDef; ask: string; prompt: string; hint: string; accept: string[] };

export interface DeckIndex {
  deck: Deck;
  fams: Map<string, FamilyDef>;
  /** 牌 → その牌が入っている組（同じ牌が複数の組に入ることがある） */
  byFace: Map<string, Piece[]>;
  /** 組 → 近い組（related を両向きにしたもの） */
  near: Map<string, Set<string>>;
  /** 組の並び順（教科書の並び。化学は近い単元が隣り合う） */
  order: Map<string, number>;
}

export function indexDeck(deck: Deck): DeckIndex {
  const fams = new Map(deck.families.map((f) => [f.id, f]));
  const byFace = new Map<string, Piece[]>();
  const near = new Map<string, Set<string>>(deck.families.map((f) => [f.id, new Set<string>()]));
  for (const f of deck.families) {
    for (const m of f.members) {
      const list = byFace.get(m.face) ?? [];
      if (!list.some((p) => p.fam === f.id)) list.push({ face: m.face, fam: f.id, def: m });
      byFace.set(m.face, list);
    }
    for (const r of f.related ?? [])
      if (fams.has(r)) {
        near.get(f.id)!.add(r);
        near.get(r)!.add(f.id);
      }
  }
  return { deck, fams, byFace, near, order: new Map(deck.families.map((f, i) => [f.id, i])) };
}

export function shuffle<T>(rng: Rng, list: T[]): T[] {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function pick<T>(rng: Rng, list: T[]): T {
  return list[Math.floor(rng() * list.length)];
}

function famsOf(ix: DeckIndex, face: string): string[] {
  return (ix.byFace.get(face) ?? []).map((p) => p.fam);
}

/** この牌たちと紛らわしい組: 牌が入っている組と、その近い組 */
export function blockedFams(ix: DeckIndex, faces: string[]): Set<string> {
  const out = new Set<string>();
  for (const face of faces)
    for (const id of famsOf(ix, face)) {
      out.add(id);
      for (const r of ix.near.get(id) ?? []) out.add(r);
    }
  return out;
}

/** 紛らわしい組に入っている牌（別の組にも入っている牌を含む） */
function blockedFaces(ix: DeckIndex, fams: Set<string>): Set<string> {
  const out = new Set<string>();
  for (const id of fams) for (const m of ix.fams.get(id)?.members ?? []) out.add(m.face);
  return out;
}

/** 同じ kind の候補を先に、足りなければほかの kind から */
function preferKind<T>(rng: Rng, items: T[], same: (t: T) => boolean, n: number): T[] {
  const a = shuffle(rng, items.filter(same));
  const b = shuffle(rng, items.filter((t) => !same(t)));
  return [...a, ...b].slice(0, n);
}

/**
 * 誤答に使う組を「紛らわしい順」に並べる: 同じ kind の牌を含む組を先に、並び順が近い組ほど前に。
 * 近い 8 組の中はまぜて、毎回同じ選択肢にならないようにする。
 */
function closeFams(ix: DeckIndex, fam: string, pool: FamilyDef[], kind: string, rng: Rng): FamilyDef[] {
  const at = ix.order.get(fam) ?? 0;
  const score = (f: FamilyDef) => (f.members.some((m) => m.kind === kind) ? 0 : 1e6) + Math.abs((ix.order.get(f.id) ?? 0) - at);
  const sorted = pool.slice().sort((a, b) => score(a) - score(b));
  return [...shuffle(rng, sorted.slice(0, 8)), ...sorted.slice(8)];
}

/** 正解を rng で決めた位置に差し込む */
function place<T>(rng: Rng, right: T, wrong: T[]): { choices: T[]; correct: number } {
  const correct = Math.floor(rng() * (wrong.length + 1));
  const choices = wrong.slice();
  choices.splice(correct, 0, right);
  return { choices, correct };
}

/** 誤答に使える牌（紛らわしい組の牌・この牌の別の意味と同じ答えは除く） */
function distractorPieces(ix: DeckIndex, face: string): Piece[] {
  const fams = blockedFams(ix, [face]);
  const faces = blockedFaces(ix, fams);
  const answers = new Set(famsOf(ix, face).map((id) => ix.byFace.get(face)!.find((p) => p.fam === id)!.def.answer));
  const out: Piece[] = [];
  const seen = new Set<string>();
  for (const f of ix.deck.families) {
    if (fams.has(f.id)) continue;
    for (const m of f.members) {
      if (faces.has(m.face) || answers.has(m.answer) || seen.has(m.face)) continue;
      seen.add(m.face);
      out.push({ face: m.face, fam: f.id, def: m });
    }
  }
  return out;
}

function uniqBy<T>(items: T[], key: (t: T) => string): T[] {
  const seen = new Set<string>();
  return items.filter((t) => (seen.has(key(t)) ? false : (seen.add(key(t)), true)));
}

/** 出題の組を選ぶ。絞り込みがあればその中から */
function choosePiece(ix: DeckIndex, face: string, rng: Rng, prefer?: Set<string>): Piece {
  const all = ix.byFace.get(face) ?? [];
  const inside = prefer ? all.filter((p) => prefer.has(p.fam)) : [];
  return pick(rng, inside.length ? inside : all);
}

/** 組の中で、この牌以外の牌（違う表のもの） */
function mates(ix: DeckIndex, fam: string, face: string): Piece[] {
  const f = ix.fams.get(fam)!;
  return uniqBy(
    f.members.filter((m) => m.face !== face).map((m) => ({ face: m.face, fam, def: m })),
    (p) => p.face,
  );
}

function makeMeaning(ix: DeckIndex, p: Piece, rng: Rng): Question | null {
  const pool = uniqBy(distractorPieces(ix, p.face), (q) => q.def.answer);
  const wrong = preferKind(rng, pool, (q) => q.def.kind === p.def.kind, 3);
  if (wrong.length < 3) return null;
  const { choices, correct } = place(rng, p, wrong);
  return {
    format: 'meaning',
    face: p.face,
    fam: p.fam,
    def: p.def,
    ask: p.def.q ?? ix.deck.prompt,
    prompt: p.face,
    choices: choices.map((c) => c.def.answer),
    correct,
    // 答え合わせで「その選択肢は何の意味か」を見せる
    notes: choices.map((c) => c.face),
  };
}

function makeReverse(ix: DeckIndex, p: Piece, rng: Rng): Question | null {
  const pool = uniqBy(distractorPieces(ix, p.face), (q) => q.def.answer);
  const wrong = preferKind(rng, pool, (q) => q.def.kind === p.def.kind, 3);
  if (wrong.length < 3) return null;
  const { choices, correct } = place(rng, p, wrong);
  // 化学は問いが牌ごとに違うので、何の答えなのかを添える
  const named = !p.def.q || p.def.q === ix.deck.prompt;
  const sub = named ? undefined : `問い: ${p.def.q}`;
  const ask = !p.def.q ? 'この意味の語は？' : named ? 'この名称の物質（イオン）は？' : 'この答えになるのはどれ？';
  return {
    format: 'reverse',
    face: p.face,
    fam: p.fam,
    def: p.def,
    ask,
    prompt: p.def.answer,
    sub,
    choices: choices.map((c) => c.face),
    correct,
    notes: choices.map((c) => c.def.answer),
  };
}

function makeFamily(ix: DeckIndex, p: Piece, rng: Rng): Question | null {
  const blocked = blockedFams(ix, [p.face]);
  const own = ix.fams.get(p.fam)!;
  const pool = ix.deck.families.filter((f) => !blocked.has(f.id) && f.label !== own.label);
  // 同じ kind の牌を含む組を優先すると、kind だけで当てられない
  const wrong = uniqBy(closeFams(ix, p.fam, pool, p.def.kind, rng), (f) => f.label).slice(0, 3);
  if (wrong.length < 3) return null;
  const { choices, correct } = place(rng, own, wrong);
  const ask = p.def.q ? 'この物質はどの組？' : 'この語はどの組？';
  return {
    format: 'family',
    face: p.face,
    fam: p.fam,
    def: p.def,
    ask,
    prompt: p.face,
    choices: choices.map((c) => c.label),
    correct,
    notes: choices.map((c) =>
      uniqBy(c.members.filter((m) => m.face !== p.face), (m) => m.face)
        .slice(0, 3)
        .map((m) => m.face)
        .join(' / '),
    ),
  };
}

/** 互いに同じ組に入らない牌を、紛らわしい組を避けて n 枚 */
function strangers(ix: DeckIndex, fam: string, around: string[], kind: string, n: number, rng: Rng): Piece[] | null {
  const out: Piece[] = [];
  const blocked = blockedFams(ix, around);
  const cands = closeFams(
    ix,
    fam,
    ix.deck.families.filter((f) => !blocked.has(f.id)),
    kind,
    rng,
  );
  for (const f of cands) {
    if (out.length >= n) break;
    const members = preferKind(rng, f.members, (m) => m.kind === kind, f.members.length);
    for (const m of members) {
      const near = blockedFams(ix, [m.face]);
      // その牌の組（別の組も含む）が、すでに選んだ牌たちのどれとも重ならないこと
      const clash = [...around, ...out.map((o) => o.face)].some((x) => famsOf(ix, x).some((id) => near.has(id)) || x === m.face);
      if (clash) continue;
      out.push({ face: m.face, fam: f.id, def: m });
      break;
    }
  }
  return out.length >= n ? out : null;
}

function makeOdd(ix: DeckIndex, p: Piece, rng: Rng): Question | null {
  const others = shuffle(rng, mates(ix, p.fam, p.face)).slice(0, 2);
  if (others.length < 2) return null;
  const group = [p, ...others];
  const odd = strangers(
    ix,
    p.fam,
    group.map((g) => g.face),
    p.def.kind,
    1,
    rng,
  );
  if (!odd) return null;
  const { choices, correct } = place(rng, odd[0], shuffle(rng, group));
  return { format: 'odd', face: p.face, fam: p.fam, def: p.def, ask: '1 枚だけ違う組の牌がある。どれ？', pieces: choices, correct };
}

function makeMeld(ix: DeckIndex, p: Piece, rng: Rng): Question | null {
  const others = shuffle(rng, mates(ix, p.fam, p.face)).slice(0, 2);
  if (others.length < 2) return null;
  const group = [p, ...others];
  const rest = strangers(
    ix,
    p.fam,
    group.map((g) => g.face),
    p.def.kind,
    3,
    rng,
  );
  if (!rest) return null;
  const pieces = shuffle(rng, [...group, ...rest]);
  const correct = pieces.map((x, i) => (group.includes(x) ? i : -1)).filter((i) => i >= 0);
  return { format: 'meld', face: p.face, fam: p.fam, def: p.def, ask: '同じ組の 3 枚を選んで面子をつくる', pieces, correct };
}

/** 頭文字と文字数。空白やハイフンは見せる（熟語の切れ目が分かるように） */
export function spellHint(face: string): string {
  const chars = [...face.trim()];
  const letters = chars.filter((c) => /\p{L}/u.test(c)).length;
  const shape = chars.map((c, i) => (i === 0 ? c : /\p{L}/u.test(c) ? '_' : c)).join(' ');
  return `${shape}（${letters} 文字）`;
}

function makeType(ix: DeckIndex, p: Piece): Question | null {
  if (!ix.deck.typed) return null;
  const accept = new Set([p.face]);
  for (const f of ix.deck.families) for (const m of f.members) if (m.answer === p.def.answer) accept.add(m.face);
  return { format: 'type', face: p.face, fam: p.fam, def: p.def, ask: 'この意味の語を綴りで打つ', prompt: p.def.answer, hint: spellHint(p.face), accept: [...accept] };
}

const MAKERS: Record<Format, (ix: DeckIndex, p: Piece, rng: Rng) => Question | null> = {
  meaning: makeMeaning,
  reverse: makeReverse,
  family: makeFamily,
  odd: makeOdd,
  meld: makeMeld,
  type: makeType,
};

/** 打った綴りをそろえる: 大文字小文字・前後の空白・中の空白の数は問わない */
export function normalizeSpelling(s: string): string {
  return s.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');
}

/** 1 文字の置き換え・抜け・余分・隣どうしの入れ替えなら true */
function oneOff(a: string, b: string): boolean {
  const x = [...a];
  const y = [...b];
  if (Math.abs(x.length - y.length) > 1) return false;
  if (x.length === y.length) {
    const diff = x.map((c, i) => (c === y[i] ? -1 : i)).filter((i) => i >= 0);
    if (diff.length === 1) return true;
    return diff.length === 2 && diff[1] === diff[0] + 1 && x[diff[0]] === y[diff[1]] && x[diff[1]] === y[diff[0]];
  }
  const [s, l] = x.length < y.length ? [x, y] : [y, x];
  let i = 0;
  while (i < s.length && s[i] === l[i]) i++;
  return s.slice(i).join('') === l.slice(i + 1).join('');
}

/** 綴りの採点。'near' は 1 文字違い（「惜しい」と出して誤答にする） */
export function judgeTyped(input: string, accept: string[]): 'ok' | 'near' | 'ng' {
  const got = normalizeSpelling(input);
  if (!got) return 'ng';
  const want = accept.map(normalizeSpelling);
  if (want.includes(got)) return 'ok';
  return want.some((w) => oneOff(got, w)) ? 'near' : 'ng';
}

/** 問題をつくる。その形がつくれない牌なら、表 → 意味 に切り替える */
export function makeQuestion(ix: DeckIndex, face: string, format: Format, rng: Rng, prefer?: Set<string>): Question | null {
  const p = choosePiece(ix, face, rng, prefer);
  if (!p) return null;
  return MAKERS[format](ix, p, rng) ?? (format === 'meaning' ? null : makeMeaning(ix, p, rng));
}

/** 選んだ 3 枚が面子になるか（3 枚とも同じ組に入っている） */
export function isMeld(ix: DeckIndex, faces: string[]): boolean {
  if (new Set(faces).size !== 3) return false;
  const [a, b, c] = faces.map((f) => new Set(famsOf(ix, f)));
  return [...a].some((id) => b.has(id) && c.has(id));
}

/** 混合のときの形: 5 種を 1 巡ずつ（順番は毎巡まぜる）。初めて見る牌は、まず意味を問う形にする */
export function mixFormat(bag: Format[], firstTime: boolean, rng: Rng): { format: Format; bag: Format[] } {
  const next = bag.length ? bag : shuffle(rng, FORMATS);
  if (firstTime) {
    const i = next.findIndex((f) => f === 'meaning' || f === 'family' || f === 'odd');
    if (i >= 0) return { format: next[i], bag: next.filter((_, j) => j !== i) };
  }
  return { format: next[0], bag: next.slice(1) };
}

/** 同じ組の仲間（答え合わせで見せる） */
export function familyOf(ix: DeckIndex, fam: string): FamilyDef | undefined {
  return ix.fams.get(fam);
}

/** この牌が入っている組の名前（複数あれば全部） */
export function famLabels(ix: DeckIndex, face: string): string[] {
  return famsOf(ix, face).map((id) => ix.fams.get(id)!.label);
}
