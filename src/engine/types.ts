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
  /** true: face が半角英字の綴りで、覚えた牌は「綴りを打つ」問題にできる */
  typed?: boolean;
}

export interface Tile {
  id: number;
  /** この局の組の番号（0 始まり） */
  fam: number;
  def: TileDef;
}

/** CPU の性格。gachi=勝ちに行く roman=高い役を狙う zako=雑 */
export type CpuStyle = 'gachi' | 'roman' | 'zako';

export interface PlayerConfig {
  name: string;
  isCpu: boolean;
  /** CPU がクイズに正解する確率 */
  skill: number;
  /** CPU の性格。無指定は 'gachi' */
  style?: CpuStyle;
  /** この人の苦手な牌の表（face）。苦手の役に使う。多くても 60 個 */
  weak?: string[];
}

export interface GameConfig {
  /** 和了に必要な面子の数（2〜4）。手牌は 3×melds+1 枚 */
  melds: number;
  rounds: number;
  players: PlayerConfig[];
  /** 開始の点。無指定は 25000 */
  startScore?: number;
  /** true: 「和了」「ドラ」「裏ドラ」以外の役が 1 つ以上ないと和了れない。無指定は true */
  shibari?: boolean;
  /** 'coop': 全員が 1 つの組として山に挑む協力戦。無指定は 'versus' */
  mode?: 'versus' | 'coop';
  /** 協力戦: 1 局の誤答の許し。無指定は 5 */
  coopLives?: number;
  /** 協力戦: 1 局あたりの目標点（目標 = これ × rounds）。無指定は 8000 */
  coopTargetPerRound?: number;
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
  /** 連続正解数（局をまたいで続く。誤答で 0） */
  streak: number;
  /** この対局で和了った回数 */
  wins: number;
  /** この局で誤答した牌の id（リベンジ・克服の役に使う） */
  missed?: number[];
  /** この対局を通した誤答数（ノーミス完走に使う） */
  totalMisses?: number;
  /** 他の人のリーチの後にリーチした（追っかけ） */
  chase?: boolean;
  /** 続けて和了った回数（今の連荘。和了るたびに +1、他の人の和了・流局で 0） */
  run?: number;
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
  /** 加点（倍率だけの役は 0） */
  pts: number;
  /** 倍率。合計 = (pts の和) × (mult の積) */
  mult?: number;
  /** 0=基本 1=良い 2=ロマン 3=役満級。演出の強さに使う */
  tier: 0 | 1 | 2 | 3;
  /** 条件の説明（1 行） */
  desc: string;
}

export interface RoundResult {
  type: 'tsumo' | 'ron' | 'draw';
  winner?: number;
  from?: number;
  winTile?: number;
  yaku: Yaku[];
  total: number;
  deltas: number[];
  /** 役の最大の tier（流局は 0） */
  tier: number;
  /** この局のドラの組 */
  dora?: number;
  /** 裏ドラの組（リーチで和了ったときだけ） */
  uraDora?: number;
  /** 協力戦の組の状況（協力戦だけ）。cleared は合計が目標に届いたか */
  coop?: { score: number; target: number; cleared: boolean; lives: number };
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

/** 協力戦の組の得点。target に rounds 局で届けば成功 */
export interface CoopTeam {
  score: number;
  target: number;
  lives: number;
}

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
  /** この局のドラの組（ctx.families の添字） */
  dora: number;
  /** 協力戦の組（cfg.mode === 'coop' のときだけある）。lives はこの局の残りの誤答の許し */
  team?: CoopTeam;
  events: GameEvent[];
}

export type Action =
  | { type: 'answer'; player: number; choice: number }
  | { type: 'tsumo'; player: number }
  | { type: 'discard'; player: number; tile: number; riichi?: boolean }
  | { type: 'claim'; player: number }
  | { type: 'pass'; player: number }
  | { type: 'next' };
