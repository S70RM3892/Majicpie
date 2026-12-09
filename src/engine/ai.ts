import { emblemOf } from './emblem';
import { bestDiscards, canTsumo, isCoop, pendingPlayer, playerDistance, riichiDiscards, turnLimit, winPreview } from './game';
import { famCounts, handDistance, waits } from './hand';
import type { Action, CpuStyle, GameState } from './types';
import { evaluate, hasRealYaku } from './yaku';

/**
 * ロマン型の調整（面子の数ごと）。面子が少ないと手が早くそろうので見逃しを増やし、
 * 面子が多いと手が遠いので見逃しを減らす。
 * cheap: これ未満の和了は見逃すことがある / skip: 山が半分以上あるときに見逃す確率 /
 * lateSkip: 山が半分を切ってから見逃す確率 / ink: 一色を狙い始める、一番多い色の割合 / inkW: 狙いの色の牌を残す強さ / pon: 鳴く確率の倍率
 */
export const ROMAN_BY_MELDS: Record<number, { cheap: number; skip: number; lateSkip: number; ink: number; inkW: number; pon: number }> = {
  2: { cheap: 7000, skip: 0.5, lateSkip: 0, ink: 0.5, inkW: 1.5, pon: 1 },
  3: { cheap: 7000, skip: 0.5, lateSkip: 0, ink: 0.5, inkW: 1.5, pon: 1 },
  4: { cheap: 7000, skip: 0.5, lateSkip: 0, ink: 0.5, inkW: 1.5, pon: 1 },
};

function roman(s: GameState): (typeof ROMAN_BY_MELDS)[number] {
  return ROMAN_BY_MELDS[s.cfg.melds] ?? ROMAN_BY_MELDS[3];
}
/** ザコ型の正答率の倍率 */
const ZAKO_SKILL = 0.75;

export function styleOf(s: GameState, player: number): CpuStyle {
  return s.cfg.players[player]?.style ?? 'gachi';
}

const pick = <T>(xs: T[], random: () => number): T => xs[Math.floor(random() * xs.length)];

/** 山がまだ十分あるか（見逃しや手作りをしてよいか） */
function early(s: GameState): boolean {
  return s.wall.length > s.players.length * turnLimit(s.cfg.melds) * 0.5;
}

/** 手牌と副露で一番多い刻印の色 */
function targetInk(s: GameState, player: number): { ink: number; share: number } {
  const p = s.players[player];
  const all = [...p.hand, ...p.melds.flat()];
  const n = [0, 0, 0];
  for (const t of all) n[emblemOf(s.ctx.tiles[t].fam).ink]++;
  const ink = n.indexOf(Math.max(...n));
  return { ink, share: n[ink] / all.length };
}

/** 聴牌の手 rest で、ロンでも役が付く待ちがあるか（1 役しばり用） */
function ronHasYaku(s: GameState, player: number, rest: number[]): boolean {
  const tiles = s.ctx.tiles;
  const need = s.cfg.melds - s.players[player].melds.length;
  const view: GameState = { ...s, players: s.players.map((q, i) => (i === player ? { ...q, hand: rest } : q)) };
  return waits(rest, tiles, need, s.ctx.families.length).some((fam) => {
    const t = tiles.find((x) => x.fam === fam && !rest.includes(x.id));
    return t !== undefined && hasRealYaku(evaluate(view, player, 'ron', t.id));
  });
}

/** 捨てたあとの不足枚数に、性格ごとの「残したい牌」の重みを足した値が最小の牌 */
function chooseDiscard(s: GameState, player: number, style: CpuStyle, random: () => number): number {
  const p = s.players[player];
  const tiles = s.ctx.tiles;
  const need = s.cfg.melds - p.melds.length;
  if (style === 'zako' && random() < 0.06) {
    // 雑: 孤立牌を残して対子を崩す
    const counts = famCounts(p.hand, tiles);
    const pairs = p.hand.filter((t) => counts.get(tiles[t].fam) === 2);
    if (pairs.length > 0) return pick(pairs, random);
  }
  if (style === 'zako' || (style === 'roman' && !early(s))) return pick(bestDiscards(s, player), random);
  const faces = new Map<string, number>();
  for (const t of p.hand) faces.set(tiles[t].def.face, (faces.get(tiles[t].def.face) ?? 0) + 1);
  const { ink, share } = targetInk(s, player);
  // ロマン: 狙いの色（一色）の牌を残す。色がそろっていないうちは弱めに寄せる
  const inkWeight = style === 'roman' ? (share >= roman(s).ink ? roman(s).inkW : 0.05) : 0.05;
  const doraWeight = style === 'roman' ? 0.5 : 0.1;
  let best = Infinity;
  let out: number[] = [];
  for (const t of p.hand) {
    const fam = tiles[t].fam;
    let v = handDistance(
      p.hand.filter((x) => x !== t),
      tiles,
      need,
    );
    // ガチ: しばりで役が無い聴牌（ツモ以外で和了れない）を避ける
    if (style === 'gachi' && v === 1 && s.cfg.shibari !== false && !isCoop(s) && !ronHasYaku(s, player, p.hand.filter((x) => x !== t))) v += 0.5;
    if (emblemOf(fam).ink === ink) v += inkWeight;
    if (fam === s.dora) v += doraWeight;
    if ((faces.get(tiles[t].def.face) ?? 0) >= 2) v += 0.02;
    if (v < best - 1e-9) [best, out] = [v, [t]];
    else if (Math.abs(v - best) < 1e-9) out.push(t);
  }
  return pick(out, random);
}

function wantsRiichi(s: GameState, style: CpuStyle, random: () => number): boolean {
  if (style === 'roman') return true;
  if (style === 'zako') return random() < 0.3;
  // ガチ: 山が残っていてツモの見込みがあるときだけ
  return s.wall.length >= 2 * s.players.length ? random() < 0.9 : random() < 0.2;
}

/** ロマン型は安い和了を見逃すことがある */
function skipsCheapWin(s: GameState, player: number, tile: number, type: 'tsumo' | 'ron', random: () => number): boolean {
  if (styleOf(s, player) !== 'roman') return false;
  const r = roman(s);
  const prob = early(s) ? r.skip : r.lateSkip;
  if (prob <= 0) return false;
  return winPreview(s, player, tile, type).total < r.cheap && random() < prob;
}

function wantsPon(s: GameState, player: number, style: CpuStyle, random: () => number): boolean {
  const p = s.players[player];
  const tile = s.lastDiscard!.tile;
  const fam = s.ctx.tiles[tile].fam;
  const need = s.cfg.melds - p.melds.length;
  const mine = p.hand.filter((t) => s.ctx.tiles[t].fam === fam).slice(0, 2);
  const rest = p.hand.filter((t) => !mine.includes(t));
  let after = Infinity;
  for (const t of rest)
    after = Math.min(
      after,
      handDistance(
        rest.filter((x) => x !== t),
        s.ctx.tiles,
        need - 1,
      ),
    );
  const before = playerDistance(s, player);
  if (style === 'zako') return after <= before ? random() < 0.9 : random() < 0.1;
  // ロマン: 門前を崩すのは一色に向かう色の牌だけ（それ以外は鳴かない）
  if (style === 'roman') {
    const t = targetInk(s, player);
    const r = roman(s);
    if (t.share < r.ink) return after < before && random() < 0.4 * r.pon;
    return after < before && emblemOf(fam).ink === t.ink && random() < 0.7 * r.pon;
  }
  // ガチ: 門前で聴牌が近いならリーチを狙って鳴かない
  if (p.melds.length === 0 && before <= 2) return false;
  return after < before && random() < 0.5;
}

/** 操作待ちの CPU の次の一手。random は 0〜1 の乱数。性格は s.cfg.players[i].style。 */
export function cpuAction(s: GameState, random: () => number = Math.random): Action {
  const player = pendingPlayer(s)!;
  const p = s.players[player];
  const style = styleOf(s, player);
  if (s.phase === 'quiz') {
    const q = s.quiz!;
    const skill = s.cfg.players[player].skill * (style === 'zako' ? ZAKO_SKILL : 1);
    if (random() < skill) return { type: 'answer', player, choice: q.correct };
    const wrong = q.choices.map((_, i) => i).filter((i) => i !== q.correct);
    return { type: 'answer', player, choice: pick(wrong, random) };
  }
  if (s.phase === 'claim') {
    if (s.claims[0].type === 'ron')
      return skipsCheapWin(s, player, s.lastDiscard!.tile, 'ron', random) ? { type: 'pass', player } : { type: 'claim', player };
    return wantsPon(s, player, style, random) ? { type: 'claim', player } : { type: 'pass', player };
  }
  if (canTsumo(s, player) && !skipsCheapWin(s, player, s.drawn!, 'tsumo', random)) return { type: 'tsumo', player };
  if (p.riichi != null) return { type: 'discard', player, tile: s.drawn! };
  const reach = riichiDiscards(s, player);
  if (reach.length > 0 && wantsRiichi(s, style, random)) {
    // リーチの捨て牌も性格の好みで選ぶ
    const pref = chooseDiscard(s, player, style === 'zako' ? 'gachi' : style, random);
    return { type: 'discard', player, tile: reach.includes(pref) ? pref : pick(reach, random), riichi: true };
  }
  return { type: 'discard', player, tile: chooseDiscard(s, player, style, random) };
}

/** 時間切れのときに代わりに打つ一手: 問題は誤答、鳴きは見送り、手番は和了できれば和了、できなければツモ切り。 */
export function timeoutAction(s: GameState): Action {
  const player = pendingPlayer(s)!;
  if (s.phase === 'quiz') return { type: 'answer', player, choice: (s.quiz!.correct + 1) % s.quiz!.choices.length };
  if (s.phase === 'claim') return { type: 'pass', player };
  if (canTsumo(s, player)) return { type: 'tsumo', player };
  return { type: 'discard', player, tile: s.drawn ?? bestDiscards(s, player)[0] };
}
