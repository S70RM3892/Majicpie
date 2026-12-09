/** 牌 1 種類の定義。face が牌の表、answer がクイズの正解。 */
export interface TileDef {
  face: string;
  /** クイズの誤答を同じ種類の答えから選ぶための分類（品詞・「名称」・「製法」など） */
  kind: string;
  answer: string;
  /** クイズの問い。無ければ deck.prompt を使う */
  q?: string;
  lv?: string;
}

/** 面子を作れる牌の組（同義語、同じ性質の物質など） */
export interface FamilyDef {
  id: string;
  label: string;
  members: TileDef[];
  /** 同じ局に並べない組（どちらの組の牌か判別できないもの） */
  related?: string[];
}

export interface Deck {
  id: string;
  name: string;
  /** クイズの既定の問い */
  prompt: string;
  families: FamilyDef[];
}

export interface Tile {
  id: number;
  /** この局の組の番号（0 始まり） */
  fam: number;
  def: TileDef;
}

export interface PlayerConfig {
  name: string;
  isCpu: boolean;
  /** CPU がクイズに正解する確率 */
  skill: number;
}

export interface GameConfig {
  /** 和了に必要な面子の数（2〜4）。手牌は 3×melds+1 枚 */
  melds: number;
  rounds: number;
  players: PlayerConfig[];
}

export interface Player {
  hand: number[];
  melds: number[][];
  discards: number[];
  score: number;
  /** この局のクイズの誤答数・自分の手番の数 */
  misses: number;
  turns: number;
  /** リーチを宣言した時の turns。していなければ null */
  riichi: number | null;
  /** リーチを宣言して捨てた牌 */
  riichiTile: number | null;
}

export type QuizPurpose = 'draw' | 'pon' | 'ron';

export interface Quiz {
  player: number;
  tile: number;
  purpose: QuizPurpose;
  prompt: string;
  choices: string[];
  correct: number;
}

export interface Yaku {
  name: string;
  pts: number;
}

export interface RoundResult {
  type: 'tsumo' | 'ron' | 'draw';
  winner?: number;
  from?: number;
  winTile?: number;
  yaku: Yaku[];
  total: number;
  deltas: number[];
}

export type GameEvent =
  | { t: 'draw'; p: number }
  | { t: 'miss'; p: number; tile: number; purpose: QuizPurpose }
  | { t: 'discard'; p: number; tile: number }
  | { t: 'pon'; p: number; tile: number }
  | { t: 'riichi'; p: number }
  | { t: 'win'; p: number; type: 'tsumo' | 'ron' }
  | { t: 'exhausted' };

/** 局ごとに作り直す、変化しないデータ */
export interface RoundCtx {
  tiles: Tile[];
  families: { id: string; label: string }[];
}

export type Phase = 'quiz' | 'act' | 'claim' | 'roundEnd' | 'gameEnd';

export interface GameState {
  cfg: GameConfig;
  rng: number;
  round: number;
  dealer: number;
  ctx: RoundCtx;
  wall: number[];
  players: Player[];
  turn: number;
  phase: Phase;
  /** 今の手番でツモった牌（ポンの直後は null） */
  drawn: number | null;
  quiz: Quiz | null;
  lastDiscard: { player: number; tile: number } | null;
  /** 捨て牌に対する鳴き・ロンの確認待ち。先頭から順に尋ねる */
  claims: { player: number; type: 'ron' | 'pon' }[];
  result: RoundResult | null;
  /** 場に出ているリーチ棒の点（供託）。次に和了った人が取る */
  pot: number;
  events: GameEvent[];
}

export type Action =
  | { type: 'answer'; player: number; choice: number }
  | { type: 'tsumo'; player: number }
  | { type: 'discard'; player: number; tile: number; riichi?: boolean }
  | { type: 'claim'; player: number }
  | { type: 'pass'; player: number }
  | { type: 'next' };
