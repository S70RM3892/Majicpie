import type { Deck, GameState, Tile } from '../engine/types';

/** 送受信用の対局状態。牌の定義は送らず、組の id と牌の表だけを持つ。 */
export type Packed = Omit<GameState, 'ctx'> & { ctx: { fams: { id: string; label: string }[]; tiles: [number, string][] } };

export function pack(s: GameState): Packed {
  return { ...s, ctx: { fams: s.ctx.families, tiles: s.ctx.tiles.map((t) => [t.fam, t.def.face]) } };
}

export function unpack(p: Packed, deck: Deck): GameState {
  const tiles: Tile[] = p.ctx.tiles.map(([fam, face], id) => {
    const def = deck.families.find((f) => f.id === p.ctx.fams[fam].id)?.members.find((m) => m.face === face);
    if (!def) throw new Error(`牌が見つからない: ${face}（アプリの版が違う可能性）`);
    return { id, fam, def };
  });
  return { ...p, ctx: { families: p.ctx.fams, tiles } };
}
