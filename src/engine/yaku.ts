import { emblemOf } from './emblem';
import { famCounts } from './hand';
import type { GameState, Tile, Yaku } from './types';

type Def = Yaku;
const d = (name: string, pts: number, tier: Yaku['tier'], desc: string, mult?: number): Def =>
  mult ? { name, pts, mult, tier, desc } : { name, pts, tier, desc };

/** 役の定義。evaluate はここから取り出して使う（ドラと品詞一色は名前と点を局ごとに変える）。 */
const D = {
  agari: d('和了', 1000, 0, '面子と雀頭をそろえて和了る'),
  tsumo: d('ツモ', 500, 0, '自分でツモった牌で和了る'),
  menzen: d('門前', 1000, 0, '一度もポンせずに和了る'),
  riichi: d('リーチ', 1000, 0, 'リーチをかけて和了る'),
  ippatsu: d('一発', 1000, 0, 'リーチから次の自分のツモまでに和了る'),
  perfect: d('全問正解', 1000, 0, 'この局の問題を 1 問も間違えずに和了る'),
  speed: d('速攻', 500, 0, '早い巡目（面子の数×2+1 巡まで）で和了る'),
  dora: d('ドラ', 500, 0, 'ドラの組の牌 1 枚ごとに加点'),
  ura: d('裏ドラ', 500, 0, 'リーチで和了ると裏ドラの組が開く。その牌 1 枚ごとに加点'),
  oya: d('親', 500, 0, '親で和了る'),
  renchan: d('連荘', 1000, 0, '前の局に続けて和了る'),
  twin: d('双子', 500, 0, '雀頭が同じ牌 2 枚'),
  twinMeld: d('双子面子', 1000, 0, '同じ牌 2 枚を含む面子が 2 つ以上'),
  sanshoku: d('三色', 500, 0, '朱・緑・紺の刻印の組がそろう（面子と雀頭で）'),
  sanmon: d('三紋', 500, 0, '丸・竹・菱の刻印の組がそろう（面子と雀頭で）'),
  dousuu: d('同数', 500, 0, '全部の組の刻印の個数が同じ'),
  choku: d('直撃', 500, 0, '1 位の人からロンする'),
  hakushiki: d('博識', 1000, 0, '連続正解 10 問以上で和了る'),
  nangoYose: d('難語寄せ', 1000, 0, '牌の 2/3 以上が B2 以上の語'),

  double: d('ダブルリーチ', 2000, 1, '最初の手番でリーチをかけて和了る'),
  yuutou: d('優等生', 2000, 1, '門前・全問正解・リーチでツモ和了'),
  sansan: d('三者三様', 1500, 1, '全部の面子が 3 枚とも違う牌'),
  ichizoku: d('一族', 2000, 1, '同じ組で面子と雀頭（5 枚）'),
  nijuu: d('二重面子', 3000, 1, '同じ組で面子 2 つ（6 枚）'),
  hadaka: d('裸単騎', 2000, 1, '面子を全部ポンして、残り 1 枚の待ちで和了る'),
  haitei: d('海底', 2000, 1, '山の最後の牌でツモ和了'),
  houtei: d('河底', 2000, 1, '最後の捨て牌でロン'),
  gyakuten: d('大逆転', 1000, 0, '和了る前が最下位で、1 位と 10000 点以上離れている'),
  revenge: d('リベンジ', 1500, 1, 'この局で間違えた牌と同じ組で和了る'),
  kokufuku: d('克服', 2500, 1, 'この局で間違えた牌そのもので和了る'),
  daihaku: d('大博識', 2500, 1, '連続正解 20 問以上で和了る'),
  kyoutaku: d('供託総取り', 2000, 1, '供託 2000 点以上を取って和了る'),
  chase: d('追っかけ', 1500, 1, '他の人のリーチの後にリーチして和了る'),
  ichinisan: d('一二三', 500, 0, '刻印の個数 1・2・3 の組がそろう'),
  nankan: d('難関', 1000, 0, 'C1 以上の語を含めて和了る'),
  joushou: d('常勝', 1500, 1, 'この対局で 3 回目以上の和了'),
  nigate: d('苦手克服', 2000, 1, '自分の苦手な牌（よく間違える牌）を 3 枚以上使って和了る。CPU には付かない'),

  isshoku: d('一色', 2000, 2, '全部の牌の刻印が同じ色（面子 2 つの手では倍率なしの 3000 点）', 2),
  doumon: d('同紋', 2000, 2, '全部の牌の刻印が同じ形（面子 2 つの手では倍率なしの 3000 点）', 2),
  kind: d('品詞一色', 2000, 2, '全部の牌が同じ種類（名詞だけ・動詞だけ・名称だけ…）', 2),
  nango: d('難語', 2000, 2, '全部の牌が B2 以上の語', 2),
  kiso: d('基礎', 2000, 2, '全部の牌が A1・A2 の語', 2),
  chouhaku: d('超博識', 0, 2, '連続正解 30 問以上で和了る', 2),
  nomiss: d('ノーミス完走', 0, 2, '対局を通して 1 問も間違えずに最終局で和了る', 2),
  sanrenpa: d('三連覇', 0, 2, '3 局続けて和了る', 2),
  jakuten: d('弱点制覇', 2000, 2, '全部の牌が自分の苦手な牌で和了る。CPU には付かない', 2),

  tenhou: d('天和', 48000, 3, '親が最初のツモで和了る'),
  chiihou: d('地和', 48000, 3, '子が最初のツモで和了る'),
  renhou: d('人和', 48000, 3, '最初のツモより前にロンする'),
  dokusen: d('独占', 48000, 3, '1 つの組の牌を全部（8 枚）使って和了る。同じ牌が 3 枚以上ある大卓では、その枚数ぶん全部'),
  kanzen: d('完全暗記', 64000, 3, '面子 3 つ以上で、一色・リーチ・全問正解を重ねる'),
  monshou: d('紋章', 48000, 3, '2 つ以上の組で、一色と同紋を重ねる'),
  nizoku: d('二族', 48000, 3, '面子 3 つ以上で、全部の牌が 2 つの組だけ'),
  kiwami: d('博識の極み', 48000, 3, '連続正解 50 問以上で和了る'),
} satisfies Record<string, Def>;

/** 役の一覧（教科書用）。tier の順に並ぶ。 */
export const YAKU: Yaku[] = Object.values(D).sort((a, b) => a.tier - b.tier);

const KIND_NAMES: Record<string, string> = { 名: '名詞', 動: '動詞', 形: '形容詞', 副: '副詞', 前: '前置詞', 句: '熟語', 接: '接続詞', 他: 'その他' };
const HARD = new Set(['B2', 'C1', 'C2']);
const VERY_HARD = new Set(['C1', 'C2']);
const BASIC = new Set(['A1', 'A2']);
/** 倍率の重なりの上限。これより上は役満級に任せる */
const MAX_MULT = 4;
/** 役満級でない和了の点の上限 */
const MAX_TOTAL = 36000;

/** 1 役しばりで数えない役（和了・ドラ・裏ドラ） */
export function isFreeYaku(y: Yaku): boolean {
  return y.name === D.agari.name || y.name.startsWith(D.dora.name) || y.name.startsWith(D.ura.name);
}

/** 1 役しばりを満たすか */
export function hasRealYaku(yaku: Yaku[]): boolean {
  return yaku.some((y) => !isFreeYaku(y));
}

/** 合計 = (pts の和) × (mult の積)。100 点単位に切り上げ。 */
export function yakuTotal(yaku: Yaku[]): number {
  const sum = yaku.reduce((a, y) => a + y.pts, 0);
  const mult = Math.min(
    MAX_MULT,
    yaku.reduce((a, y) => a * (y.mult ?? 1), 1),
  );
  const top = yaku.some((y) => y.tier === 3) ? Infinity : MAX_TOTAL;
  return Math.min(top, Math.ceil((sum * mult) / 100) * 100);
}

interface Group {
  tiles: number[];
  pair: boolean;
  fam: number;
}

/** xs を sizes の大きさの組に分けるすべての方法 */
function partitions(xs: number[], sizes: number[]): number[][][] {
  if (sizes.length === 0) return [[]];
  const [k, ...rest] = sizes;
  const [first, ...others] = xs;
  const out: number[][][] = [];
  const pick = (from: number, chosen: number[]): void => {
    if (chosen.length === k - 1) {
      const g = [first, ...chosen];
      const left = others.filter((x) => !chosen.includes(x));
      for (const p of partitions(left, rest)) out.push([g, ...p]);
      return;
    }
    for (let i = from; i < others.length; i++) pick(i + 1, [...chosen, others[i]]);
  };
  pick(0, []);
  return out;
}

const hasTwin = (g: number[], tiles: Tile[]): boolean => new Set(g.map((t) => tiles[t].def.face)).size < g.length;

/**
 * 和了形の手牌を面子と雀頭に分ける。組ごとの枚数で面子と雀頭の数は 1 通りに決まるが、
 * どの牌をどの面子に入れるかは選べるので、「同じ牌を寄せる」分け方と「違う牌に散らす」分け方の 2 つを返す。
 */
function arrangements(hand: number[], tiles: Tile[]): Group[][] | null {
  const byFam = new Map<number, number[]>();
  for (const t of hand) byFam.set(tiles[t].fam, [...(byFam.get(tiles[t].fam) ?? []), t]);
  const twin: Group[] = [];
  const spread: Group[] = [];
  let pairs = 0;
  for (const [fam, ts] of byFam) {
    const c = ts.length;
    const pair = c % 3 === 2;
    if (c % 3 === 1) return null;
    pairs += pair ? 1 : 0;
    const sizes = [...Array<number>(Math.floor(c / 3)).fill(3), ...(pair ? [2] : [])];
    let bestT: number[][] | null = null;
    let bestS: number[][] | null = null;
    let vT = -1;
    let vS = -1;
    for (const p of partitions(ts, sizes)) {
      const melds = p.filter((g) => g.length === 3);
      const pairTwin = pair && hasTwin(p[p.length - 1], tiles) ? 1 : 0;
      const twinMelds = melds.filter((g) => hasTwin(g, tiles)).length;
      const t = pairTwin + twinMelds;
      const sp = (melds.length - twinMelds) * 2 + pairTwin;
      if (t > vT) [vT, bestT] = [t, p];
      if (sp > vS) [vS, bestS] = [sp, p];
    }
    for (const g of bestT!) twin.push({ tiles: g, pair: g.length === 2, fam });
    for (const g of bestS!) spread.push({ tiles: g, pair: g.length === 2, fam });
  }
  if (pairs !== 1) return null;
  return [twin, spread];
}

export interface EvalOptions {
  /** 裏ドラを数える（実際の和了のときだけ。予告では見せない）。uraFam が無ければ数えない */
  ura?: boolean;
  /** 和了の時に引いた裏ドラの組 */
  uraFam?: number;
}

/**
 * 和了の役。手牌に和了牌が無ければ足して判定する（ロンの予告用）。和了形でなければ空。
 * ロンの放銃者は s.lastDiscard から読む。
 */
export function evaluate(s: GameState, winner: number, type: 'tsumo' | 'ron', winTile: number, opts: EvalOptions = {}): Yaku[] {
  const p = s.players[winner];
  const tiles = s.ctx.tiles;
  const hand = p.hand.includes(winTile) ? p.hand : [...p.hand, winTile];
  if (hand.length !== 3 * (s.cfg.melds - p.melds.length) + 2) return [];
  const arr = arrangements(hand, tiles);
  if (!arr) return [];
  let best: Yaku[] = [];
  let bestTotal = -1;
  for (const groups of arr) {
    const open = p.melds.map((m) => ({ tiles: m, pair: false, fam: tiles[m[0]].fam }));
    const y = judge(s, winner, type, winTile, [...open, ...groups], opts);
    const t = yakuTotal(y);
    if (t > bestTotal) [best, bestTotal] = [y, t];
  }
  return best;
}

function judge(s: GameState, winner: number, type: 'tsumo' | 'ron', winTile: number, groups: Group[], opts: EvalOptions): Yaku[] {
  const p = s.players[winner];
  const tiles = s.ctx.tiles;
  const all = groups.flatMap((g) => g.tiles);
  const defs = all.map((t) => tiles[t].def);
  const fams = groups.map((g) => g.fam);
  const melds = groups.filter((g) => !g.pair);
  const out: Yaku[] = [];
  const add = (y: Def, extra?: Partial<Yaku>): void => {
    const v = { ...y, ...extra };
    if (v.mult === undefined) delete v.mult;
    out.push(v);
  };
  const closed = p.melds.length === 0;
  const riichi = p.riichi != null;
  const streak = p.streak ?? 0;
  const wall = s.wall.length;

  // 役満級
  const famCount = famCounts(all, tiles);
  const inks = new Set(fams.map((f) => emblemOf(f).ink));
  const shapes = new Set(fams.map((f) => emblemOf(f).shape));
  const counts = new Set(fams.map((f) => emblemOf(f).count));
  const firstDraw = type === 'tsumo' && p.turns === 1 && s.players.every((q) => q.melds.length === 0);
  if (firstDraw && s.dealer === winner) add(D.tenhou);
  if (firstDraw && s.dealer !== winner) add(D.chiihou);
  if (type === 'ron' && p.turns === 0 && closed) add(D.renhou);
  if ([...famCount.values()].some((c, f) => c >= Math.max(8, s.ctx.tiles.reduce((k, t) => k + (t.fam === f ? 1 : 0), 0)))) add(D.dokusen);
  if (s.cfg.melds >= 3 && inks.size === 1 && riichi && p.misses === 0) add(D.kanzen);
  else if (inks.size === 1 && shapes.size === 1 && famCount.size >= 2) add(D.monshou);
  if (s.cfg.melds >= 3 && famCount.size <= 2) add(D.nizoku);
  if (streak >= 50) add(D.kiwami);
  if (out.length > 0) return out;

  // 基本
  add(D.agari);
  if (type === 'tsumo') add(D.tsumo);
  if (closed) add(D.menzen);
  if (riichi) {
    add(D.riichi);
    if (p.riichi === 1) add(D.double);
    if (p.turns <= p.riichi! + (type === 'tsumo' ? 1 : 0)) add(D.ippatsu);
    if (p.chase) add(D.chase);
  }
  if (p.misses === 0) add(D.perfect);
  if (closed && riichi && p.misses === 0 && type === 'tsumo') add(D.yuutou);
  if (p.turns <= 1 + 2 * s.cfg.melds) add(D.speed);
  if (s.dealer === winner) add(D.oya);
  const run = p.run ?? 0;
  if (run >= 2) add(D.sanrenpa);
  else if (run >= 1) add(D.renchan);
  if ((p.wins ?? 0) >= 2) add(D.joushou);
  const dora = s.dora ?? -1;
  const nDora = all.filter((t) => tiles[t].fam === dora).length;
  if (nDora > 0) add(D.dora, { name: `ドラ ${nDora}`, pts: D.dora.pts * nDora });
  if (opts.ura && riichi && opts.uraFam != null) {
    const nUra = all.filter((t) => tiles[t].fam === opts.uraFam).length;
    if (nUra > 0) add(D.ura, { name: `裏ドラ ${nUra}`, pts: D.ura.pts * nUra });
  }

  // 形
  const pairG = groups.find((g) => g.pair)!;
  if (hasTwin(pairG.tiles, tiles)) add(D.twin);
  const twinMelds = melds.filter((g) => hasTwin(g.tiles, tiles)).length;
  if (twinMelds >= 2) add(D.twinMeld);
  else if (twinMelds === 0) add(D.sansan);
  const perFam = new Map<number, number>();
  for (const g of melds) perFam.set(g.fam, (perFam.get(g.fam) ?? 0) + 1);
  if ([...perFam.values()].some((c) => c >= 2)) add(D.nijuu);
  if (melds.some((g) => g.fam === pairG.fam)) add(D.ichizoku);
  if (p.melds.length === s.cfg.melds) add(D.hadaka);

  // 刻印
  // 面子 2 つの小さい手では一色・同紋がそろいやすいので、倍率なしの加点にする
  const small = s.cfg.melds <= 2 ? { pts: 3000, mult: undefined, tier: 1 as const } : {};
  if (inks.size === 1) add(D.isshoku, small);
  else if (inks.size === 3) add(D.sanshoku);
  if (shapes.size === 1) add(D.doumon, small);
  else if (shapes.size === 3) add(D.sanmon);
  if (counts.size === 3) add(D.ichinisan);
  else if (counts.size === 1) add(D.dousuu);

  // 牌の属性。その局の牌のほとんどが当てはまる性質は役にしない
  const share = (f: (t: Tile) => boolean): number => tiles.filter(f).length / tiles.length;
  const kind = defs[0].kind;
  if (defs.every((x) => x.kind === kind) && share((t) => t.def.kind === kind) < 0.6)
    add(D.kind, { name: `${KIND_NAMES[kind] ?? kind}一色` });
  const isHard = (t: Tile): boolean => HARD.has(t.def.lv ?? '');
  const hardShare = share(isHard);
  const nHard = defs.filter((x) => HARD.has(x.lv ?? '')).length;
  if (hardShare < 0.9) {
    if (nHard === defs.length) add(D.nango);
    else if (nHard * 3 >= defs.length * 2) add(D.nangoYose);
  }
  if (defs.every((x) => BASIC.has(x.lv ?? ''))) add(D.kiso);
  if (defs.some((x) => VERY_HARD.has(x.lv ?? ''))) add(D.nankan);
  // 苦手の牌（人だけ。CPU は苦手の表を持たない扱い）
  const pc = s.cfg.players[winner];
  if (pc && !pc.isCpu && pc.weak && pc.weak.length > 0) {
    const weak = new Set(pc.weak);
    const nWeak = defs.filter((x) => weak.has(x.face)).length;
    if (nWeak === defs.length) add(D.jakuten);
    else if (nWeak >= 3) add(D.nigate);
  }

  // 状況
  if (wall === 0) add(type === 'tsumo' ? D.haitei : D.houtei);
  const before = s.players.map((q) => q.score);
  const spread = Math.max(...before) !== Math.min(...before);
  if (before[winner] === Math.min(...before) && Math.max(...before) - before[winner] >= 10000) add(D.gyakuten);
  const from = type === 'ron' ? s.lastDiscard?.player : undefined;
  if (from !== undefined && spread && before[from] === Math.max(...before)) add(D.choku);
  const missed = p.missed ?? [];
  if (missed.some((t) => tiles[t].def.face === tiles[winTile].def.face && tiles[t].fam === tiles[winTile].fam)) add(D.kokufuku);
  else if (missed.some((t) => tiles[t].fam === tiles[winTile].fam)) add(D.revenge);
  if (streak >= 30) add(D.chouhaku);
  else if (streak >= 20) add(D.daihaku);
  else if (streak >= 10) add(D.hakushiki);
  if ((s.pot ?? 0) >= 2000) add(D.kyoutaku);
  if ((p.totalMisses ?? p.misses) === 0 && s.round === s.cfg.rounds - 1 && s.cfg.rounds > 1) add(D.nomiss);
  return out;
}

/** 役の最大の tier */
export function maxTier(yaku: Yaku[]): number {
  return yaku.reduce((a, y) => Math.max(a, y.tier), 0);
}
