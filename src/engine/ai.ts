import { bestDiscards, canTsumo, pendingPlayer, playerDistance, riichiDiscards } from './game';
import { handDistance } from './hand';
import type { Action, GameState } from './types';

/** 操作待ちの CPU の次の一手。random は 0〜1 の乱数。 */
export function cpuAction(s: GameState, random: () => number = Math.random): Action {
  const player = pendingPlayer(s)!;
  const p = s.players[player];
  if (s.phase === 'quiz') {
    const q = s.quiz!;
    if (random() < s.cfg.players[player].skill) return { type: 'answer', player, choice: q.correct };
    const wrong = q.choices.map((_, i) => i).filter((i) => i !== q.correct);
    return { type: 'answer', player, choice: wrong[Math.floor(random() * wrong.length)] };
  }
  if (s.phase === 'claim') {
    if (s.claims[0].type === 'ron') return { type: 'claim', player };
    // ポンは、鳴いて 1 枚捨てたあとに和了へ近づくときだけ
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
    return after < playerDistance(s, player) && random() < 0.8 ? { type: 'claim', player } : { type: 'pass', player };
  }
  if (canTsumo(s, player)) return { type: 'tsumo', player };
  if (p.riichi != null) return { type: 'discard', player, tile: s.drawn! };
  const reach = riichiDiscards(s, player);
  if (reach.length > 0 && random() < 0.9) return { type: 'discard', player, tile: reach[Math.floor(random() * reach.length)], riichi: true };
  const best = bestDiscards(s, player);
  return { type: 'discard', player, tile: best[Math.floor(random() * best.length)] };
}

/** 時間切れのときに代わりに打つ一手: 問題は誤答、鳴きは見送り、手番は和了できれば和了、できなければツモ切り。 */
export function timeoutAction(s: GameState): Action {
  const player = pendingPlayer(s)!;
  if (s.phase === 'quiz') return { type: 'answer', player, choice: (s.quiz!.correct + 1) % s.quiz!.choices.length };
  if (s.phase === 'claim') return { type: 'pass', player };
  if (canTsumo(s, player)) return { type: 'tsumo', player };
  return { type: 'discard', player, tile: s.drawn ?? bestDiscards(s, player)[0] };
}
