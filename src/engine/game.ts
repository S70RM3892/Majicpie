import { handDistance, isComplete } from './hand';
import { rand, randInt, shuffle } from './rng';
import { payments, RIICHI_COST, scoreWin } from './score';
import type { Action, CoopTeam, Deck, FamilyDef, GameConfig, GameState, Player, QuizPurpose, RoundCtx, RoundResult, Tile, Yaku } from './types';
import { evaluate, hasRealYaku, yakuTotal } from './yaku';

/** 開始の点の既定値（cfg.startScore で変えられる） */
export const START_SCORE = 25000;
/** 協力戦: 1 局あたりの目標点（目標 = これ × 局数）と、1 局の誤答の許し */
export const COOP_TARGET_PER_ROUND = 8000;
export const COOP_LIVES = 5;
const MEMBERS_PER_FAMILY = 4;
const COPIES = 2;
/** 対局の人数の上限（大卓） */
export const MAX_PLAYERS = 8;
/** 大卓の同じ牌の枚数（4 人卓は 2 枚） */
const BIG_COPIES = 3;
/**
 * 5 人以上の大卓の牌。同じ牌を 3 枚に増やし、組の数は人数に比例させる（牌の総数は 4 人卓の 人数/4 倍）。
 * 同じ牌が多いぶん面子がそろいやすく、手番を待つ時間が長い大卓でも 1 局が早く決まる。
 * 組の少ないデッキでは組を増やしきれないので、足りない分だけ同じ牌をさらに増やす。
 */
export function tableSpec(deck: Deck, melds: number, players: number): { families: number; copies: number } {
  const base = familyCount(melds);
  if (players <= 4) return { families: base, copies: COPIES };
  const need = (base * MEMBERS_PER_FAMILY * COPIES * players) / 4;
  // 関連する組は同じ局に入れないので、使える組の 7 割までにとどめる
  const room = Math.floor(usableFamilies(deck).length * 0.7);
  const families = Math.max(Math.ceil(base / 2), Math.min(Math.ceil(need / (MEMBERS_PER_FAMILY * BIG_COPIES)), room));
  return { families, copies: Math.max(BIG_COPIES, Math.ceil(need / (families * MEMBERS_PER_FAMILY))) };
}

/** 局に使う組の数。面子が多いほど牌の種類を増やす。 */
export function familyCount(melds: number): number {
  return 6 + 4 * melds;
}

/** 1 人がツモれる回数の上限。これを過ぎると流局。 */
export function turnLimit(melds: number): number {
  return 4 + 4 * melds;
}

/** 組ごとの選ばれやすさ（苦手な牌を含む組を重くする）。無指定は 1。 */
export type Weights = (familyId: string) => number;

export function usableFamilies(deck: Deck): FamilyDef[] {
  return deck.families.filter((f) => f.members.length >= MEMBERS_PER_FAMILY);
}

function pickFamilies(s: { rng: number }, deck: Deck, n: number, weights?: Weights): FamilyDef[] {
  const chosen: FamilyDef[] = [];
  let pool = usableFamilies(deck);
  while (chosen.length < n && pool.length > 0) {
    const ws = pool.map((f) => Math.max(0.01, weights ? weights(f.id) : 1));
    let r = rand(s) * ws.reduce((a, b) => a + b, 0);
    let i = 0;
    while (i < pool.length - 1 && r >= ws[i]) r -= ws[i++];
    const f = pool[i];
    chosen.push(f);
    const blocked = new Set([f.id, ...(f.related ?? [])]);
    pool = pool.filter((g) => !blocked.has(g.id) && !(g.related ?? []).includes(f.id));
  }
  if (chosen.length < n) throw new Error(`牌の組が足りない（${chosen.length}/${n}）`);
  return chosen;
}

function buildRound(s: { rng: number }, deck: Deck, melds: number, players: number, weights?: Weights): RoundCtx {
  const { families, copies } = tableSpec(deck, melds, players);
  const fams = pickFamilies(s, deck, families, weights);
  const tiles: Tile[] = [];
  fams.forEach((f, fam) => {
    const members = shuffle(s, f.members.slice()).slice(0, MEMBERS_PER_FAMILY);
    for (const def of members) for (let c = 0; c < copies; c++) tiles.push({ id: tiles.length, fam, def });
  });
  return { tiles, families: fams.map((f) => ({ id: f.id, label: f.label })) };
}

export function createGame(deck: Deck, cfg: GameConfig, seed: number, weights?: Weights): GameState {
  if (cfg.players.length < 2 || cfg.players.length > MAX_PLAYERS) throw new Error(`人数は 2〜${MAX_PLAYERS} 人`);
  const s: GameState = {
    cfg,
    rng: seed | 0,
    round: 0,
    dealer: 0,
    ctx: { tiles: [], families: [] },
    wall: [],
    players: cfg.players.map(() => ({
      hand: [],
      melds: [],
      discards: [],
      score: cfg.startScore ?? START_SCORE,
      misses: 0,
      turns: 0,
      riichi: null,
      riichiTile: null,
      streak: 0,
      wins: 0,
      missed: [],
      totalMisses: 0,
      chase: false,
      run: 0,
    })),
    turn: 0,
    phase: 'act',
    drawn: null,
    quiz: null,
    lastDiscard: null,
    claims: [],
    result: null,
    pot: 0,
    dora: 0,
    events: [],
  };
  if (cfg.mode === 'coop') s.team = newTeam(cfg);
  startRound(s, deck, weights);
  return s;
}

function startRound(s: GameState, deck: Deck, weights?: Weights): void {
  s.ctx = buildRound(s, deck, s.cfg.melds, s.players.length, weights);
  s.wall = shuffle(
    s,
    s.ctx.tiles.map((t) => t.id),
  );
  const handSize = 3 * s.cfg.melds + 1;
  for (const p of s.players) {
    p.hand = s.wall.splice(0, handSize);
    p.melds = [];
    p.discards = [];
    p.misses = 0;
    p.turns = 0;
    p.riichi = null;
    p.riichiTile = null;
    p.missed = [];
    p.chase = false;
  }
  // ドラは局の組から 1 つ。裏ドラは状態に置かず、リーチで和了った時に引く（先に分からないように）
  s.dora = randInt(s, s.ctx.families.length);
  if (isCoop(s)) team(s).lives = s.cfg.coopLives ?? COOP_LIVES;
  // 山は 1 人あたり turnLimit 巡ぶんだけ使う（残りは使わない牌）
  s.wall.length = Math.min(s.wall.length, s.players.length * turnLimit(s.cfg.melds));
  s.turn = s.dealer;
  s.lastDiscard = null;
  s.claims = [];
  s.result = null;
  s.events = [];
  startTurn(s, deck);
}

/** 牌のクイズを作る。誤答は、同じ局に並べない組以外から、同じ kind の答えを選ぶ。 */
function makeQuiz(s: GameState, deck: Deck, player: number, tileId: number, purpose: QuizPurpose): void {
  const tile = s.ctx.tiles[tileId];
  const famId = s.ctx.families[tile.fam].id;
  const own = deck.families.find((f) => f.id === famId)!;
  const blocked = new Set([famId, ...(own.related ?? [])]);
  const blockedFaces = new Set<string>();
  for (const f of deck.families) if (blocked.has(f.id)) for (const m of f.members) blockedFaces.add(m.face);
  const same = new Set<string>();
  const other = new Set<string>();
  for (const f of deck.families) {
    if (blocked.has(f.id)) continue;
    for (const m of f.members) {
      if (m.answer === tile.def.answer || blockedFaces.has(m.face)) continue;
      (m.kind === tile.def.kind ? same : other).add(m.answer);
    }
  }
  const wrong = shuffle(s, [...same]).slice(0, 3);
  if (wrong.length < 3) wrong.push(...shuffle(s, [...other].filter((a) => !same.has(a))).slice(0, 3 - wrong.length));
  const correct = randInt(s, wrong.length + 1);
  const choices = wrong.slice();
  choices.splice(correct, 0, tile.def.answer);
  s.quiz = { player, tile: tileId, purpose, prompt: tile.def.q ?? deck.prompt, choices, correct };
  s.phase = 'quiz';
}

export function isCoop(s: GameState): boolean {
  return s.cfg.mode === 'coop';
}

function newTeam(cfg: GameConfig): CoopTeam {
  return { score: 0, target: (cfg.coopTargetPerRound ?? COOP_TARGET_PER_ROUND) * cfg.rounds, lives: cfg.coopLives ?? COOP_LIVES };
}

/** 協力戦の組（古い状態に無ければ作る） */
function team(s: GameState): CoopTeam {
  return (s.team ??= newTeam(s.cfg));
}

function coopResult(s: GameState): RoundResult['coop'] {
  const t = team(s);
  return { score: t.score, target: t.target, cleared: t.score >= t.target, lives: t.lives };
}

/** 流局（山が尽きた・協力戦で誤答の許しが尽きた） */
function drawRound(s: GameState): void {
  s.events.push({ t: 'exhausted' });
  s.result = { type: 'draw', yaku: [], total: 0, deltas: s.players.map(() => 0), tier: 0, dora: s.dora };
  if (isCoop(s)) s.result.coop = coopResult(s);
  s.quiz = null;
  s.drawn = null;
  s.claims = [];
  s.phase = 'roundEnd';
}

function startTurn(s: GameState, deck: Deck): void {
  if (s.wall.length === 0) {
    drawRound(s);
    return;
  }
  const p = s.players[s.turn];
  const tile = s.wall.pop()!;
  p.hand.push(tile);
  p.turns++;
  s.drawn = tile;
  s.events.push({ t: 'draw', p: s.turn });
  makeQuiz(s, deck, s.turn, tile, 'draw');
}

/** 裏ドラの組を、和了の時点の乱数で引く（ドラとは別の組） */
function drawUra(s: GameState): number {
  const nf = s.ctx.families.length;
  return ((s.dora ?? 0) + 1 + randInt(s, nf - 1)) % nf;
}

function win(s: GameState, winner: number, type: 'tsumo' | 'ron', tile: number, from?: number): void {
  const ura = s.players[winner].riichi != null ? drawUra(s) : undefined;
  const { yaku, total, tier, uraDora } = scoreWin(s, winner, type, tile, ura);
  const coop = isCoop(s);
  // 協力戦は点のやりとりをせず、組の得点に足す
  const deltas = coop ? s.players.map(() => 0) : payments(s.players.length, winner, total, from);
  if (coop) team(s).score += total;
  // 場のリーチ棒は和了った人が取る
  deltas[winner] += s.pot ?? 0;
  s.pot = 0;
  s.players.forEach((p, i) => {
    p.score += deltas[i];
    p.run = i === winner ? (p.run ?? 0) + 1 : 0;
  });
  s.players[winner].wins = (s.players[winner].wins ?? 0) + 1;
  s.events.push({ t: 'win', p: winner, type });
  s.result = { type, winner, from, winTile: tile, yaku, total, deltas, tier, dora: s.dora };
  if (uraDora !== undefined) s.result.uraDora = uraDora;
  if (coop) s.result.coop = coopResult(s);
  s.quiz = null;
  s.claims = [];
  s.phase = 'roundEnd';
}

function need(s: GameState, p: Player): number {
  return s.cfg.melds - p.melds.length;
}

/** 1 役しばりを満たすか（しばりが無ければ常に true） */
function yakuOk(s: GameState, player: number, tile: number, type: 'tsumo' | 'ron'): boolean {
  return s.cfg.shibari === false || hasRealYaku(evaluate(s, player, type, tile));
}

export function canTsumo(s: GameState, player: number): boolean {
  const p = s.players[player];
  return (
    s.phase === 'act' && s.turn === player && s.drawn !== null && isComplete(p.hand, s.ctx.tiles, need(s, p)) && yakuOk(s, player, s.drawn, 'tsumo')
  );
}

function canRon(s: GameState, player: number, tile: number): boolean {
  // 協力戦は全員が仲間なので、捨て牌へのロンは無い
  if (isCoop(s)) return false;
  const p = s.players[player];
  return isComplete([...p.hand, tile], s.ctx.tiles, need(s, p)) && yakuOk(s, player, tile, 'ron');
}

/**
 * tile で和了ったときの役の予告（アシストと「役なし」の案内用。裏ドラは数えない）。
 * tsumo は手牌にある牌、ron は手牌に無い牌（捨て牌）を渡す。ok は和了形で、しばりも満たすとき true。
 */
export function winPreview(s: GameState, player: number, tile: number, type: 'tsumo' | 'ron'): { ok: boolean; yaku: Yaku[]; total: number } {
  const p = s.players[player];
  const hand = type === 'ron' || !p.hand.includes(tile) ? [...p.hand.filter((t) => t !== tile), tile] : p.hand;
  if (!isComplete(hand, s.ctx.tiles, need(s, p))) return { ok: false, yaku: [], total: 0 };
  const yaku = evaluate(s, player, type, tile);
  const ok = !(type === 'ron' && isCoop(s)) && (s.cfg.shibari === false || hasRealYaku(yaku));
  return { ok, yaku, total: yakuTotal(yaku) };
}

function canPon(s: GameState, player: number, tile: number): boolean {
  const p = s.players[player];
  const fam = s.ctx.tiles[tile].fam;
  return p.riichi == null && need(s, p) > 0 && p.hand.filter((t) => s.ctx.tiles[t].fam === fam).length >= 2;
}

/** リーチを宣言して捨てられる牌。門前で、捨てたあと聴牌になり、点と山が残っているときだけ。 */
export function riichiDiscards(s: GameState, player: number): number[] {
  const p = s.players[player];
  if (s.phase !== 'act' || s.turn !== player || p.riichi != null || p.melds.length > 0) return [];
  // 協力戦はリーチ棒を出さないので、点が足りなくてもリーチできる
  if ((!isCoop(s) && p.score < RIICHI_COST) || s.wall.length < s.players.length) return [];
  return p.hand.filter(
    (t) =>
      handDistance(
        p.hand.filter((x) => x !== t),
        s.ctx.tiles,
        s.cfg.melds,
      ) === 1,
  );
}

function doDiscard(s: GameState, deck: Deck, player: number, tile: number): void {
  const p = s.players[player];
  p.hand.splice(p.hand.indexOf(tile), 1);
  p.discards.push(tile);
  s.drawn = null;
  s.quiz = null;
  s.lastDiscard = { player, tile };
  s.events.push({ t: 'discard', p: player, tile });
  const n = s.players.length;
  const order = Array.from({ length: n - 1 }, (_, i) => (player + 1 + i) % n);
  s.claims = [
    ...order.filter((q) => canRon(s, q, tile)).map((q) => ({ player: q, type: 'ron' as const })),
    ...order.filter((q) => canPon(s, q, tile)).map((q) => ({ player: q, type: 'pon' as const })),
  ];
  s.phase = 'claim';
  settleClaims(s, deck);
}

/** 確認待ちが無くなったら次の人のツモへ進む */
function settleClaims(s: GameState, deck: Deck): void {
  if (s.claims.length > 0) {
    s.phase = 'claim';
    return;
  }
  s.turn = (s.lastDiscard!.player + 1) % s.players.length;
  startTurn(s, deck);
}

/** 今、操作を待っているプレイヤー。局の終わりは null。 */
export function pendingPlayer(s: GameState): number | null {
  if (s.phase === 'quiz') return s.quiz!.player;
  if (s.phase === 'claim') return s.claims[0].player;
  if (s.phase === 'act') return s.turn;
  return null;
}

/** 操作を 1 つ適用した新しい状態を返す。不正な操作は例外。 */
export function step(prev: GameState, a: Action, deck: Deck, weights?: Weights): GameState {
  const s: GameState = { ...structuredClone({ ...prev, ctx: null }), ctx: prev.ctx } as GameState;
  s.events = [];
  const bad = (): never => {
    throw new Error(`不正な操作: ${a.type}（phase=${s.phase}）`);
  };

  if (a.type === 'next') {
    if (s.phase !== 'roundEnd') bad();
    if (s.round + 1 >= s.cfg.rounds) {
      s.phase = 'gameEnd';
      return s;
    }
    s.round++;
    s.dealer = (s.dealer + 1) % s.players.length;
    startRound(s, deck, weights);
    return s;
  }
  if (a.player !== pendingPlayer(s)) bad();
  const p = s.players[a.player];

  switch (a.type) {
    case 'answer': {
      if (s.phase !== 'quiz') bad();
      const quiz = s.quiz!;
      const ok = a.choice === quiz.correct;
      s.quiz = null;
      p.streak = ok ? (p.streak ?? 0) + 1 : 0;
      if (!ok) {
        p.misses++;
        p.totalMisses = (p.totalMisses ?? 0) + 1;
        p.missed = [...(p.missed ?? []), quiz.tile];
        s.events.push({ t: 'miss', p: a.player, tile: quiz.tile, purpose: quiz.purpose });
        // 協力戦: 人間の誤答で組の許しが 1 減り、尽きたら流局（CPU の誤答では減らない。人の暗記で勝負が決まるように）
        if (isCoop(s) && !s.cfg.players[a.player].isCpu && --team(s).lives <= 0) {
          team(s).lives = 0;
          drawRound(s);
          break;
        }
      }
      if (quiz.purpose === 'draw') {
        // 誤答はツモ切り
        if (ok) s.phase = 'act';
        else doDiscard(s, deck, a.player, quiz.tile);
        break;
      }
      const discard = s.lastDiscard!;
      if (!ok) {
        // 誤答した人は、この捨て牌にはもう手を出せない
        s.claims = s.claims.filter((c) => c.player !== a.player);
        settleClaims(s, deck);
        break;
      }
      s.players[discard.player].discards.pop();
      if (quiz.purpose === 'ron') {
        p.hand.push(discard.tile);
        win(s, a.player, 'ron', discard.tile, discard.player);
        break;
      }
      const fam = s.ctx.tiles[discard.tile].fam;
      const mine = p.hand.filter((t) => s.ctx.tiles[t].fam === fam).slice(0, 2);
      p.hand = p.hand.filter((t) => !mine.includes(t));
      p.melds.push([discard.tile, ...mine]);
      p.turns++;
      s.events.push({ t: 'pon', p: a.player, tile: discard.tile });
      s.claims = [];
      s.turn = a.player;
      s.drawn = null;
      s.phase = 'act';
      break;
    }
    case 'tsumo':
      if (!canTsumo(s, a.player)) bad();
      win(s, a.player, 'tsumo', s.drawn!);
      break;
    case 'discard':
      if (s.phase !== 'act' || !p.hand.includes(a.tile)) bad();
      // リーチ中は手を変えられない（ツモった牌しか捨てられない）
      if (p.riichi != null && a.tile !== s.drawn) bad();
      if (a.riichi) {
        if (!riichiDiscards(s, a.player).includes(a.tile)) bad();
        p.chase = s.players.some((q, i) => i !== a.player && q.riichi != null);
        p.riichi = p.turns;
        p.riichiTile = a.tile;
        if (!isCoop(s)) {
          p.score -= RIICHI_COST;
          s.pot = (s.pot ?? 0) + RIICHI_COST;
        }
        s.events.push({ t: 'riichi', p: a.player });
      }
      doDiscard(s, deck, a.player, a.tile);
      break;
    case 'claim': {
      if (s.phase !== 'claim') bad();
      makeQuiz(s, deck, a.player, s.lastDiscard!.tile, s.claims[0].type);
      break;
    }
    case 'pass':
      if (s.phase !== 'claim') bad();
      s.claims.shift();
      settleClaims(s, deck);
      break;
  }
  return s;
}

/** 捨てたあとの不足枚数が最小になる牌（CPU と「おすすめ」用） */
export function bestDiscards(s: GameState, player: number): number[] {
  const p = s.players[player];
  const n = need(s, p);
  let best = Infinity;
  let out: number[] = [];
  for (const t of p.hand) {
    const d = handDistance(
      p.hand.filter((x) => x !== t),
      s.ctx.tiles,
      n,
    );
    if (d < best) [best, out] = [d, [t]];
    else if (d === best) out.push(t);
  }
  return out;
}

export function playerDistance(s: GameState, player: number): number {
  const p = s.players[player];
  return handDistance(p.hand, s.ctx.tiles, need(s, p));
}
