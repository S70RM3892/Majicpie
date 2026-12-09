// スキンの一覧。絵のファイルは使わず、全部「CSS 変数の値の組」で表す。
import type { Rarity, Skin, SkinSlot } from './index';
import { unlockFor, type Unlock } from './unlocks';

export interface SkinDef extends Skin {
  vars: Record<string, string>;
  /** 手に入れ方（スタンプで交換 / 覚え具合の条件 / 再テスト）。一覧の最後でまとめて付ける */
  unlock: Unlock;
}

type RawSkin = Omit<SkinDef, 'unlock'>;

export const SLOTS: SkinSlot[] = ['tile', 'table', 'world', 'cutin', 'fx', 'frame'];
export const SLOT_NAMES: Record<SkinSlot, string> = { tile: '牌', table: '卓', world: '背景', cutin: 'カットイン', fx: '粒', frame: '枠' };
export const RARITIES: Rarity[] = ['N', 'R', 'SR', 'SSR'];

// ── 色の計算（明度差の確認と、厚みの色を作るため） ──
function rgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '').slice(0, 6);
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
}
export function mix(a: string, b: string, t: number): string {
  const [x, y] = [rgb(a), rgb(b)];
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
}
export function luminance(hex: string): number {
  const c = rgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

type Base = [id: string, name: string, rarity: Rarity, desc: string];

// 牌: 表・厚み・背・背の影・文字（+ 表の飾り）
function tile([id, name, rarity, desc]: Base, face: string, side: string, back: string, back2: string, ink: string, art = 'none'): RawSkin {
  const light = luminance(face) > 0.4;
  return {
    id: `tile.${id}`, slot: 'tile', name, rarity, desc,
    vars: {
      '--ivory': face, '--ivory2': side,
      '--ivoryHi': mix(face, '#ffffff', light ? 0.7 : 0.14),
      '--ivoryLo': mix(face, side, 0.55),
      '--tileBack': back, '--tileBack2': back2,
      '--tileInk': ink, '--tileInk2': mix(ink, face, 0.3),
      '--tileArt': art,
    },
  };
}

// 卓: 天板・面の色違い 2 つ・縁・縁の厚み
function table([id, name, rarity, desc]: Base, felt: string, felt2: string, felt3: string, rim: string, rimEdge: string): RawSkin {
  return { id: `table.${id}`, slot: 'table', name, rarity, desc, vars: { '--felt': felt, '--felt2': felt2, '--felt3': felt3, '--rim': rim, '--rimEdge': rimEdge } };
}

type Tones = string | [string, string, string];
const tones = (t: Tones): [string, string, string] => (typeof t === 'string' ? [t, mix(t, '#000000', 0.07), mix(t, '#000000', 0.14)] : t);

// 背景: 空 3 段・惑星 3 色・輪・月・山並み 3 層（各 3 色）・星
function world([id, name, rarity, desc]: Base, sky: string[], planet: string[], ring: string, moon: string, a: Tones, b: Tones, c: Tones, star = 'transparent'): RawSkin {
  const vars: Record<string, string> = { '--ring': ring, '--moon': moon, '--star': star };
  sky.forEach((v, i) => (vars[`--sky${i + 1}`] = v));
  planet.forEach((v, i) => (vars[i ? `--planet${i + 1}` : '--planet'] = v));
  (['A', 'B', 'C'] as const).forEach((k, j) => tones([a, b, c][j]).forEach((v, i) => (vars[`--ridge${k}${i + 1}`] = v)));
  return { id: `world.${id}`, slot: 'world', name, rarity, desc, vars };
}

function cutin([id, name, rarity, desc]: Base, c1: string, c2: string, bg: string): RawSkin {
  return { id: `cutin.${id}`, slot: 'cutin', name, rarity, desc, vars: { '--cut1': c1, '--cut2': c2, '--cutBg': bg } };
}

function particles([id, name, rarity, desc]: Base, ...c: [string, string, string, string]): RawSkin {
  return { id: `fx.${id}`, slot: 'fx', name, rarity, desc, vars: { '--fx1': c[0], '--fx2': c[1], '--fx3': c[2], '--fx4': c[3] } };
}

function frame([id, name, rarity, desc]: Base, f1: string, f2: string): RawSkin {
  return { id: `frame.${id}`, slot: 'frame', name, rarity, desc, vars: { '--frame1': f1, '--frame2': f2 } };
}

// 牌の表の飾り（単色の小さな図形だけ。文字の邪魔をしない隅に置く）
const corner = (c: string) => `linear-gradient(135deg, ${c} 0 9%, transparent 9%), linear-gradient(315deg, ${c} 0 9%, transparent 9%)`;
const stripe = (...c: string[]) => `linear-gradient(90deg, ${c.map((v, i) => `${v} ${(i * 100) / c.length}% ${((i + 1) * 100) / c.length}%`).join(', ')}) top / 100% 6px no-repeat`;
const dots = (c: string) => `radial-gradient(circle at 84% 13%, ${c} 0 3px, transparent 3.5px), radial-gradient(circle at 15% 87%, ${c} 0 2.5px, transparent 3px), radial-gradient(circle at 76% 80%, ${c} 0 1.5px, transparent 2px)`;

const RAW: RawSkin[] = [
  // ── 牌（32） ──
  tile(['ivory', '象牙', 'N', '基地の標準品。どの星でも読みやすい。'], '#f8f2e2', '#ded3b8', '#e98a2b', '#b86414', '#27304d'),
  tile(['blue', '白×青', 'N', '観測隊の制服と同じ配色。'], '#fbfdff', '#d3dce9', '#3a78c9', '#25538f', '#1f2d4d'),
  tile(['matcha', '抹茶', 'N', '温室で育てた葉の色。落ち着く。'], '#f1f4e2', '#d2d9b4', '#74a03c', '#4f7423', '#2b3a1d'),
  tile(['sakura', '桜', 'N', '春の補給船が運んでくる色。'], '#fff3f4', '#efcdd3', '#ea8ba2', '#b9607a', '#4a2633'),
  tile(['mint', 'ミント', 'N', '酸素の残りが多い気がする。'], '#eefaf4', '#c4e5d5', '#3db894', '#288a6c', '#1d3d34'),
  tile(['caramel', 'キャラメル', 'N', '携行食の包み紙から生まれた。'], '#fbf1e1', '#e3cba8', '#b97a3e', '#8a5524', '#3d2614'),
  tile(['sand', '砂岩', 'N', '砂丘の星で切り出した石板。'], '#f5ecd7', '#dccaa3', '#d3a964', '#a47f3b', '#3b2f20'),
  tile(['sky', '空色', 'N', '晴れた昼の高原の色。'], '#f3f9ff', '#cfe0f0', '#5fb0e6', '#3a82b5', '#1c3550'),
  tile(['lemon', 'レモン', 'N', '照明弾の黄色。目が覚める。'], '#fffbe6', '#ede0a6', '#f2c230', '#c39612', '#3a3214'),
  tile(['grape', '葡萄', 'N', '紫の荒野のおみやげ。'], '#f8f3fb', '#dccfe6', '#8c6cc4', '#634899', '#2e2246'),
  tile(['brick', '煉瓦', 'N', '最初の基地の壁と同じ。'], '#fbf2ec', '#e5cfc2', '#c65b3f', '#93402a', '#3d221a'),
  tile(['moss', '苔', 'N', '岩陰でひっそり育つ。'], '#f2f3e6', '#d3d6b8', '#5c7a4a', '#3f5633', '#26301f'),
  tile(['slate', '石板', 'N', '記録用の石板。静かな灰色。'], '#f2f4f7', '#d1d6df', '#5f6b82', '#434d61', '#202838'),
  tile(['peach', '桃', 'N', '夕方の着陸灯の色。'], '#fff4ec', '#f0d3c0', '#f4a275', '#c7764b', '#452a1e'),
  tile(['ice', '氷', 'R', '氷河の星の薄い氷。角が光る。'], '#eef8fd', '#c3e2f1', '#8fd3f0', '#4ea7cf', '#173a52', corner('#bfe6f7')),
  tile(['coral', '珊瑚', 'R', '珊瑚礁の海で見つけた赤。'], '#fff0ea', '#f1c9bb', '#e2594a', '#a93a2e', '#3e1d18'),
  tile(['night', '夜', 'R', '夜勤の当番用。暗くても読める。'], '#2b3352', '#1a2038', '#4b5aa0', '#2f3a72', '#f4efe1'),
  tile(['moon', '月', 'R', '月面の砂の、くすんだ銀。'], '#f4f1e8', '#d5d0c2', '#b4b8c9', '#7f8499', '#2d3142', corner('#e2ded2')),
  tile(['deepsea', '深海', 'R', '海の底の探査機と同じ塗装。'], '#e9f6f6', '#bfdcdc', '#1e6f8a', '#124a5e', '#12333f'),
  tile(['copper', '銅', 'R', '鉱脈から掘った銅板。'], '#fbf1ea', '#e4cdbd', '#b8693f', '#7f4426', '#3a2016'),
  tile(['tea', '紅茶', 'R', '休憩室の香り。'], '#f7ecdf', '#dcc5a8', '#9a4a2e', '#6b301b', '#3a2015'),
  tile(['suit', '宇宙服', 'R', '船外活動の白。汚れにくい。'], '#fafbfc', '#d9dde3', '#aab3c0', '#7d8796', '#2a2f3a', stripe('#f08a2e', '#fafbfc', '#f08a2e')),
  tile(['strawberry', '苺ミルク', 'R', '甘い補給食の限定色。'], '#fff5f7', '#f3d1da', '#f06f8e', '#c24a68', '#4b1f2b'),
  tile(['honey', '蜂蜜', 'R', '温室の巣箱から。とろっとした金色。'], '#fff8e4', '#f0dca0', '#e8a317', '#b37806', '#3d2a07'),
  tile(['lavender', '薄紫の霧', 'R', '紫の荒野の朝靄。'], '#f6f2ff', '#d9d0ef', '#a68fe0', '#7a63b8', '#2d2448'),
  tile(['blackgold', '黒×金', 'SR', '隊長だけが持つ特注品。'], '#23232b', '#121217', '#f2c230', '#a77f0c', '#f6d36b', corner('#f2c230')),
  tile(['jade', '翡翠', 'SR', '洞窟で掘り当てた緑の石。'], '#e7f6ee', '#b7dcc8', '#1f9e74', '#13694d', '#0f3326', corner('#9fd9bd')),
  tile(['amethyst', '紫水晶', 'SR', '結晶の洞窟の奥にあった。'], '#f4efff', '#d4c6f2', '#7d4fd1', '#54309c', '#2a1650', dots('#b9a0ef')),
  tile(['lava', '溶岩', 'SR', '冷えた溶岩の板。背はまだ熱い。'], '#2e2422', '#1b1514', '#ff7a2e', '#c2410c', '#ffd9b0', corner('#ff7a2e')),
  tile(['aurora', '極光', 'SR', '夜空の光の帯を写しとった。'], '#16304a', '#0c1d30', '#3ddc97', '#7d63b8', '#e8fff6', stripe('#3ddc97', '#8ff0e0', '#7d63b8')),
  tile(['starchart', '星図', 'SSR', '航路を刻んだ紺の板。背は金と青緑の二重。'], '#1d2550', '#111735', '#f2c230', '#2ea69a', '#fff4cf', dots('#f2c230')),
  tile(['rainbow', '虹のパネル', 'SSR', '全部の星の色を集めた。背は赤と青緑。'], '#fffdf8', '#e9e1d0', '#e2594a', '#2ea69a', '#27304d', stripe('#e2594a', '#f08a2e', '#f2c230', '#3a9f66', '#2ea69a', '#7d63b8')),

  // ── 卓（26） ──
  table(['teal', '標準の卓', 'N', '基地の食堂にある、いつもの卓。'], '#2f9f95', '#37aaa0', '#2a958c', '#f7f2e6', '#cfc5ae'),
  table(['green', '草原の卓', 'N', '昔ながらの緑。目にやさしい。'], '#3a9a5c', '#44a866', '#338d53', '#f7f2e6', '#cfc5ae'),
  table(['navy', '紺の卓', 'N', '司令室の会議机。'], '#2f4a8a', '#3a5699', '#2a427c', '#f7f2e6', '#cfc5ae'),
  table(['wine', '葡萄酒の卓', 'N', '少し大人の雰囲気。'], '#8a3550', '#97405b', '#7d2f48', '#f7f2e6', '#cfc5ae'),
  table(['wood', '木の卓', 'N', '温室の木で作った手作りの卓。'], '#a8784a', '#b38456', '#9a6c41', '#f3e6cf', '#c9b190'),
  table(['sand', '砂の卓', 'N', '砂丘のキャンプで広げる卓。'], '#c79f62', '#d1aa6e', '#bb9358', '#fbf5e8', '#d8cab0'),
  table(['slate', '石板の卓', 'N', '静かな灰色。集中したいときに。'], '#4f5a6e', '#5a6579', '#465064', '#eef0f4', '#c5cad4'),
  table(['sky', '空の卓', 'N', '空色の天板。気分が晴れる。'], '#4c9bd6', '#58a6df', '#438fc9', '#f7f9fc', '#cdd8e6'),
  table(['purple', '紫の卓', 'N', '夜の休憩室の卓。'], '#6f58a8', '#7b64b3', '#654e9c', '#f7f2e6', '#cfc5ae'),
  table(['orange', '橙の卓', 'N', '探査機と同じ橙。元気が出る。'], '#d9772a', '#e28436', '#cc6c22', '#fbf3e6', '#dccbb0'),
  table(['moss', '苔の卓', 'N', '岩場の野営地で使う卓。'], '#56703f', '#617c49', '#4c6437', '#f1efe0', '#cbc6a8'),
  table(['coral', '珊瑚の卓', 'N', '海辺の基地の卓。'], '#cf584c', '#d96559', '#c24e43', '#fbf3ee', '#e0c6bb'),
  table(['night', '夜の卓', 'R', '照明を落とした夜の卓。縁も暗い。'], '#1f2745', '#29325a', '#1a2139', '#3b4570', '#252d4d'),
  table(['snow', '雪の卓', 'R', '雪原の観測所の白い卓。'], '#8fb0cf', '#9dbad7', '#84a6c6', '#ffffff', '#b3c4d6'),
  table(['mint', 'ミントの卓', 'R', '涼しい色の天板。'], '#36a986', '#41b592', '#2f9b7a', '#f4fbf8', '#bfe0d3'),
  table(['cocoa', 'ココアの卓', 'R', '温かい飲み物が合う卓。'], '#5a3a2c', '#664535', '#4f3226', '#efe2d2', '#c4ad94'),
  table(['ocean', '深海の卓', 'R', '海底基地の卓。少し冷たい。'], '#155e7a', '#1c6b89', '#11526b', '#e6f3f5', '#a9cbd2'),
  table(['sakura', '桜の卓', 'R', '春だけ出てくる特別な卓。'], '#c9667f', '#d3738b', '#bd5c75', '#fff4f6', '#eac3cd'),
  table(['mustard', '芥子の卓', 'R', '格納庫の作業台。'], '#b98a14', '#c5961f', '#ab7f10', '#fbf6e3', '#ddcc98'),
  table(['steel', '鋼の卓', 'R', '宇宙船の床板と同じ鋼。'], '#5f6e80', '#6a798c', '#566476', '#d9dee5', '#9aa4b1'),
  table(['blackgold', '黒金の卓', 'SR', '縁は金。隊長室の卓。'], '#23232b', '#2e2e38', '#1b1b22', '#f2c230', '#a77f0c'),
  table(['lava', '溶岩の卓', 'SR', '天板の割れ目から溶岩が見える。'], '#3a2420', '#4a2e27', '#a8401a', '#ff7a2e', '#b34a12'),
  table(['jade', '翡翠の卓', 'SR', '一枚の翡翠から削り出した。'], '#137a5c', '#1f9e74', '#0f664c', '#e7f6ee', '#8fcbb0'),
  table(['cosmos', '宇宙の卓', 'SR', '星の海に浮かぶ卓。'], '#1b1f3b', '#2b2f5e', '#3a2f6b', '#b4bce0', '#6f78a8'),
  table(['royal', '王家の卓', 'SSR', '深紅に金の面。勝つと様になる。'], '#7a1f3d', '#8f2a4a', '#c8961a', '#f2c230', '#a77f0c'),
  table(['rainbow', '極彩の卓', 'SSR', '青緑・橙・紫の三面と赤い縁。'], '#2ea69a', '#f08a2e', '#7d63b8', '#ffffff', '#e2594a'),

  // ── 背景（26） ──
  world(['dusk', '薄明の谷', 'N', '最初に降り立った谷。'], ['#4f62b8', '#a892d4', '#f6c4a4'], ['#fbe3bf', '#f3cfa6', '#e9b98f'], '#fbe9cf', '#fde9d2', ['#9d8fd6', '#8f80cb', '#8474c0'], ['#49bfae', '#3fb3a3', '#36a596'], ['#278e86', '#21807b', '#1b716f']),
  world(['noon', '昼の高原', 'N', '真昼の青空と緑の丘。'], ['#3d8fd9', '#7cc3ec', '#c9eef2'], ['#f4f7fb', '#dfe7f2', '#c7d4e8'], '#ffffff', '#ffffff', '#8fb3da', '#5fb57e', '#3a8f5c'),
  world(['sunset', '夕焼けの尾根', 'N', '一日の終わり、空が燃える。'], ['#5b4a9e', '#e0728a', '#f8b26a'], ['#ffd98a', '#f7c260', '#eba64a'], '#ffe6b0', '#fff0d0', '#b0628a', '#7d3f72', '#4f2a5a'),
  world(['night', '夜の平原', 'N', '星がよく見える静かな夜。'], ['#141b3b', '#232d5a', '#37427c'], ['#dfe3f3', '#c8cee6', '#aeb5d6'], '#8a93c0', '#f6ecc4', '#39467f', '#283367', '#1b2350', '#fff6d0'),
  world(['snow', '雪原の星', 'N', '一面の雪。足あとが残る。'], ['#7fa8d6', '#b3d1ec', '#e4f0f8'], ['#ffffff', '#e6edf6', '#d1dbea'], '#ffffff', '#ffffff', '#a3bddc', '#cfdff0', '#eef4fa'),
  world(['desert', '砂丘の星', 'N', '乾いた風が砂を運ぶ。'], ['#5aa6d4', '#a9d6e0', '#f4e3c0'], ['#fff3dc', '#f5dfb6', '#ebc98f'], '#fff6e2', '#ffffff', '#e1b277', '#d49a58', '#b97b3e'),
  world(['ocean', '群島の海', 'N', '小さな島がいくつも浮かぶ。'], ['#3f9bd6', '#86cbe6', '#d6f1ee'], ['#ffffff', '#e2f2f5', '#c6e4ea'], '#ffffff', '#ffffff', '#6cc4cf', '#2f93b2', '#1c6a8c'),
  world(['forest', '森の惑星', 'N', '背の高い木が並ぶ緑の星。'], ['#6fb59a', '#a6d6b4', '#e4f1d2'], ['#f6f2d8', '#e9e2b4', '#d8cf92'], '#fbf7e2', '#fffbe8', '#7bae7a', '#4a8a58', '#2c6440'),
  world(['rust', '赤錆の荒野', 'N', '鉄を多く含む赤い大地。'], ['#b65a45', '#de8b62', '#f2c49a'], ['#fde7c8', '#f6d0a4', '#e9b47e'], '#ffe9cc', '#fff1dc', '#a4553f', '#853d30', '#612a24'),
  world(['mist', '霧の朝', 'N', '霧が晴れるのを待つ朝。'], ['#8e9bb3', '#b7c0d0', '#e2e5ea'], ['#fbfbfb', '#eceef2', '#dcdfe6'], '#ffffff', '#ffffff', '#a9b2c3', '#8592a8', '#66738b'),
  world(['meadow', '若草の丘', 'N', 'ピクニック日和。'], ['#64b6e8', '#a6dcf2', '#eef8e0'], ['#fffbe0', '#fff1b0', '#f6e08a'], '#ffffff', '#ffffff', '#9fcf8a', '#6fb35f', '#4a9446'),
  world(['clay', '粘土の谷', 'N', 'やわらかい土の色の谷。'], ['#8a6f9e', '#c99a9a', '#f0d0b0'], ['#ffe8d0', '#f6d0b0', '#e8b890'], '#ffeedd', '#fff2e4', '#b07e74', '#9a6352', '#7a4a3c'),
  world(['lava', '溶岩の惑星', 'R', '足もとは熱い。空まで赤い。'], ['#2a1416', '#5c2020', '#b8412a'], ['#ffb04a', '#ff8a2e', '#e8661c'], '#ffcf7a', '#ffd9a0', '#5a2a24', '#3e1d1a', '#241110'),
  world(['sakura', '桜の丘', 'R', '花びらの色の山並み。'], ['#8fb8e6', '#f6c6d6', '#fde8ee'], ['#ffffff', '#ffe3ec', '#f8cbd9'], '#ffffff', '#ffffff', '#f0a9c0', '#e387a6', '#b9607f'),
  world(['space', '宇宙の窓', 'R', '基地の窓から見た暗い宇宙。'], ['#0b0e1f', '#141a36', '#23294f'], ['#7d63b8', '#6a52a3', '#584390'], '#f2c230', '#e8ecf5', '#3a3f55', '#2c3044', '#1e2132', '#ffffff'),
  world(['glacier', '氷河', 'R', '青い氷が何層も重なる。'], ['#2f6fa8', '#6fb3dc', '#c8ecf6'], ['#f2fbff', '#d6f0fa', '#b8e3f2'], '#e8faff', '#ffffff', '#9fd3ea', '#6cb8dc', '#3f93c2'),
  world(['reef', '珊瑚礁', 'R', '赤い珊瑚と青緑の海。'], ['#2aa1c0', '#74d0d8', '#d8f5ee'], ['#ffe0d6', '#ffc3b0', '#f6a08a'], '#fff0e8', '#ffffff', '#f08a7a', '#e2594a', '#1f7f8a'),
  world(['violet', '紫の荒野', 'R', '空も大地も紫色。'], ['#3a2a6e', '#6e4fa8', '#c69ad8'], ['#ffe4f4', '#f6c6e6', '#e8a6d6'], '#ffe9f6', '#fff0fa', '#8a5fb8', '#6a4296', '#4a2c74'),
  world(['dune', '黄金の砂丘', 'R', '夕日で砂が金色に光る。'], ['#e88a3a', '#f2b14e', '#fbe08a'], ['#fffbe8', '#fff0b8', '#f8dc84'], '#fffbe0', '#ffffff', '#e0a03a', '#c98426', '#a6641a'),
  world(['rain', '雨上がり', 'R', '雨のあとの澄んだ空気。'], ['#5a7fb0', '#9cc0d6', '#eaf0d8'], ['#ffffff', '#eef3f6', '#dbe5ec'], '#ffffff', '#ffffff', '#7aa6a0', '#4f8a80', '#2f6a64'),
  world(['aurora', '極光の夜', 'SR', '夜空に緑の光の帯がかかる。'], ['#0f1d33', '#1c5a5a', '#3ddc97'], ['#e8f4ff', '#cde6f5', '#b2d6ea'], '#7d63b8', '#f0fff8', '#1e3a52', '#163045', '#0e2236', '#d8fff0'),
  world(['twinsun', '双子の太陽', 'SR', '太陽が 2 つ。影も 2 つ。'], ['#f08a2e', '#f6b14a', '#fde3a0'], ['#fff6c8', '#ffe58a', '#ffd04a'], '#ffffff', '#fff0a0', '#d26a2a', '#a8501e', '#7a3816'),
  world(['crystal', '結晶の洞窟', 'SR', '天井に青緑の結晶が光る。'], ['#241a44', '#3e2a74', '#5e44a8'], ['#8ff0e0', '#5fd8c8', '#3cbcae'], '#8ff0e0', '#c8b4ff', '#5a3fa0', '#3d2b7c', '#2a1d5c', '#8ff0e0'),
  world(['nebula', '星雲', 'SR', '赤紫のガスの雲の中。'], ['#1a1240', '#5a2a78', '#e2594a'], ['#f2c230', '#e8a317', '#c98a12'], '#ffd9e8', '#ffffff', '#3a1f5a', '#2a1646', '#1b0e32', '#ffd9e8'),
  world(['galaxy', '銀河の中心', 'SSR', '星が一番多い場所。燃える惑星と青緑の輪。'], ['#070a1a', '#2a1f5e', '#7d63b8'], ['#ffd86b', '#ff9d4a', '#e2594a'], '#8ff0e0', '#ffffff', '#2c2a6a', '#1d1d4e', '#101030', '#ffffff'),
  world(['rainbow', '虹の惑星', 'SSR', '縞の惑星と、三色の山並み。'], ['#4aa8e8', '#9be0f0', '#fff4c8'], ['#f2c230', '#e2594a', '#7d63b8'], '#2ea69a', '#ffffff', '#f08a2e', '#3a9f66', '#7d63b8'),

  // ── カットイン（16） ──
  cutin(['classic', '標準の帯', 'N', '赤と黄色。いつもの和了。'], '#e2594a', '#f2c230', '#1b2238ee'),
  cutin(['teal', '青緑の閃き', 'N', '涼しい色の帯。'], '#2ea69a', '#f2c230', '#13283aee'),
  cutin(['purple', '紫電', 'N', '紫の稲妻のような帯。'], '#7d63b8', '#f08a2e', '#1d1634ee'),
  cutin(['leaf', '若葉', 'N', '緑と黄色の明るい帯。'], '#3a9f66', '#e8e05a', '#132a1fee'),
  cutin(['blue', '蒼天', 'N', '青空の帯。'], '#3a78c9', '#8fd3f0', '#101d36ee'),
  cutin(['ink', '墨', 'N', '白と黒だけ。渋い。'], '#5b6485', '#f7f2e6', '#0d1120ee'),
  cutin(['orange', '夕陽', 'N', '橙の光が差しこむ。'], '#f08a2e', '#ffe08a', '#2a1a12ee'),
  cutin(['sakura', '桜吹雪', 'R', '花びらの色の帯。'], '#e98aa0', '#fff1f3', '#2e1a24ee'),
  cutin(['ice', '氷結', 'R', '冷たく光る帯。'], '#4ea7cf', '#e8faff', '#0e2233ee'),
  cutin(['lava', '噴火', 'R', '溶岩が吹き上がる帯。'], '#ff6a1a', '#ffd04a', '#1f0d0aee'),
  cutin(['mint', 'ミント', 'R', 'すっきりした緑と淡い黄。'], '#3db894', '#fff6a0', '#0f2a24ee'),
  cutin(['berry', '木いちご', 'R', '濃い赤と金。'], '#c24a68', '#f2c230', '#2a0f1aee'),
  cutin(['gold', '黄金', 'SR', '金一色の、勝者の帯。'], '#e8a317', '#fff4cf', '#1a1408ee'),
  cutin(['aurora', '極光', 'SR', '緑と紫の光の帯。'], '#3ddc97', '#7d63b8', '#0a1a24ee'),
  cutin(['orbit', '軌道', 'SR', '青緑と赤の二本の軌道。'], '#2ea69a', '#e2594a', '#151032ee'),
  cutin(['supernova', '超新星', 'SSR', '星が弾ける瞬間の色。'], '#f2c230', '#e2594a', '#2a0a3aee'),

  // ── 粒（16） ──
  particles(['standard', '標準の粒', 'N', '橙・青緑・黄・赤の四色。'], '#f08a2e', '#2ea69a', '#f2c230', '#e2594a'),
  particles(['sakura', '花びら', 'N', '桜色の粒が舞う。'], '#f7a8c0', '#fff1f3', '#e98aa0', '#ffd0dc'),
  particles(['ice', '氷片', 'N', '冷たい青の粒。'], '#8fd3f0', '#e8faff', '#4ea7cf', '#c8b4ff'),
  particles(['leaf', '若葉', 'N', '緑の葉っぱの粒。'], '#7bc96f', '#3a9f66', '#d6e86a', '#2ea69a'),
  particles(['ink', '墨と紙', 'N', '黒と生成りの粒。'], '#27304d', '#f7f2e6', '#5b6485', '#cfc5ae'),
  particles(['sun', '陽光', 'N', '黄色い光の粒。'], '#f2c230', '#ffe08a', '#f08a2e', '#fff4cf'),
  particles(['sea', '波しぶき', 'N', '海の青としぶきの白。'], '#2f93b2', '#8fd3f0', '#ffffff', '#2ea69a'),
  particles(['candy', '金平糖', 'R', '甘い色の小さな粒。'], '#ff8fb1', '#8fd3f0', '#fff07a', '#b9a0ff'),
  particles(['ember', '火の粉', 'R', '焚き火から舞う火の粉。'], '#ff6a1a', '#ffd04a', '#e2594a', '#3a2422'),
  particles(['berry', '木の実', 'R', '赤と紫の実。'], '#e2594a', '#c24a68', '#f7a8c0', '#7d63b8'),
  particles(['mint', 'ミント', 'R', 'すっきりした粒。'], '#3db894', '#b8f0dc', '#f2c230', '#ffffff'),
  particles(['dusk', '薄明', 'R', '夕方の空の色の粒。'], '#7d63b8', '#f08a2e', '#4f62b8', '#f6c4a4'),
  particles(['gold', '金貨の雨', 'SR', '金色の粒がざらざら降る。'], '#f2c230', '#e8a317', '#fff4cf', '#c98a12'),
  particles(['aurora', '極光', 'SR', '緑と紫の光の粒。'], '#3ddc97', '#7d63b8', '#8ff0e0', '#1c5a5a'),
  particles(['crystal', '結晶', 'SR', '洞窟の結晶のかけら。'], '#8ff0e0', '#c8b4ff', '#ffffff', '#5e44a8'),
  particles(['rainbow', '虹の紙吹雪', 'SSR', '赤・黄・青緑・紫。お祭りの粒。'], '#e2594a', '#f2c230', '#2ea69a', '#7d63b8'),

  // ── 枠（16） ──
  frame(['paper', '標準の枠', 'N', '生成りの丸い枠。'], '#f7f2e6', '#cfc5ae'),
  frame(['orange', '橙の枠', 'N', '探査機の色。'], '#f08a2e', '#c56a17'),
  frame(['teal', '青緑の枠', 'N', '基地の色。'], '#2ea69a', '#1e7d77'),
  frame(['purple', '紫の枠', 'N', '夜の色。'], '#7d63b8', '#5a4491'),
  frame(['coral', '赤の枠', 'N', '警報灯の色。'], '#e2594a', '#a93a2e'),
  frame(['green', '緑の枠', 'N', '温室の色。'], '#3a9f66', '#26704a'),
  frame(['ink', '墨の枠', 'N', '引きしまる紺。'], '#27304d', '#121829'),
  frame(['sky', '空の枠', 'R', '晴れた空の青。'], '#5fb0e6', '#3a82b5'),
  frame(['sakura', '桜の枠', 'R', '春の色。'], '#f7a8c0', '#c97a92'),
  frame(['lemon', 'レモンの枠', 'R', '明るい黄色。'], '#f2c230', '#c79a12'),
  frame(['mint', 'ミントの枠', 'R', '淡い緑。'], '#8fe0c4', '#3db894'),
  frame(['silver', '銀の枠', 'R', '宇宙服の金具の色。'], '#d9dde3', '#8a93a3'),
  frame(['gold', '金の枠', 'SR', '勲章と同じ金。'], '#f2c230', '#8a6a10'),
  frame(['lava', '溶岩の枠', 'SR', '熱で赤く光る。'], '#ff7a2e', '#7a2410'),
  frame(['ice', '氷の枠', 'SR', '透きとおる白と青。'], '#e8faff', '#4ea7cf'),
  frame(['star', '星の冠', 'SSR', '星図の紫に、光の白。'], '#fff4cf', '#7d63b8'),
];

/** 各枠の最初の 1 個が既定（最初から持っている） */
export const DEFAULTS = Object.fromEntries(SLOTS.map((slot) => [slot, RAW.find((s) => s.slot === slot)!.id])) as Record<SkinSlot, string>;
export const DEFAULT_IDS = new Set(Object.values(DEFAULTS));

const nth = new Map<string, number>();
export const SKINS: SkinDef[] = RAW.map((s) => {
  const key = `${s.slot}.${s.rarity}`;
  const i = nth.get(key) ?? 0;
  nth.set(key, i + 1);
  return { ...s, unlock: unlockFor(s.id, s.rarity, i, DEFAULT_IDS.has(s.id)) };
});
export const BY_ID = new Map(SKINS.map((s) => [s.id, s]));

/** 既定の値の組（未装備の変数を埋めるため） */
export function skinVars(equipped: Record<SkinSlot, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const slot of SLOTS) Object.assign(out, (BY_ID.get(equipped[slot]) ?? BY_ID.get(DEFAULTS[slot])!).vars);
  return out;
}
