import type { Deck, FamilyDef, TileDef } from '../engine/types';

// 物理の公式・単位・法則の牌。組は単元（力学・熱・波・電磁気・原子）。
// 同じ kind の中に、同じ式が 2 つ正解になる牌を入れない。

const PROMPT = 'この量・関係を表す式は？';
const t = (kind: string, question?: string) => (face: string, answer: string, q?: string): TileDef => {
  const qq = q ?? question;
  return qq ? { face, kind, answer, q: qq } : { face, kind, answer };
};

const mech = t('力学');
const heat = t('熱');
const wave = t('波');
const em = t('電磁気');
const atom = t('原子');
const unit = t('単位', 'ほかの単位で表すと？');
const constant = t('定数', '値は？（有効数字 2〜3 桁）');
const law = t('法則', 'どんな法則（原理）？');

const families: FamilyDef[] = [
  {
    id: 'kinematics',
    label: '等加速度直線運動',
    related: ['projectile'],
    members: [
      mech('等加速度の速度 v', 'v = v₀+at'),
      mech('等加速度の変位 x', 'x = v₀t+½at²'),
      mech('v²−v₀²', '2ax'),
      mech('自由落下の速さ', 'v = gt'),
      mech('自由落下の距離', 'y = ½gt²'),
      mech('投げ上げの最高点', 'h = v₀²/(2g)', '初速度 v₀ で鉛直に投げ上げたときの最高点の高さは？'),
    ],
  },
  {
    id: 'projectile',
    label: '放物運動',
    related: ['kinematics'],
    members: [
      mech('水平投射の水平距離', 'x = v₀t', '速さ v₀ で水平に投げた t 秒後の水平距離は？'),
      mech('最高点に達する時刻', 't = v₀sinθ/g', '初速度 v₀、仰角 θ で投げたとき最高点に達する時刻は？'),
      mech('斜方投射の最高点', 'H = (v₀sinθ)²/(2g)', '初速度 v₀、仰角 θ で投げたときの最高点の高さは？'),
      mech('水平到達距離', 'v₀²sin2θ/g', '初速度 v₀、仰角 θ で投げたとき、同じ高さに戻るまでの水平距離は？'),
    ],
  },
  {
    id: 'force',
    label: 'いろいろな力',
    related: ['laws-mech'],
    members: [
      mech('運動方程式', 'ma = F'),
      mech('重力', 'W = mg'),
      mech('動摩擦力', 'F = μ′N'),
      mech('最大摩擦力', 'F₀ = μN'),
      mech('フックの法則', 'F = kx'),
      mech('浮力', 'F = ρVg'),
      mech('圧力', 'p = F/S'),
    ],
  },
  {
    id: 'energy',
    label: '仕事とエネルギー',
    related: ['laws-mech'],
    members: [
      mech('仕事 W', 'W = Fx cosθ'),
      mech('仕事率 P', 'P = W/t'),
      mech('運動エネルギー', 'K = ½mv²'),
      mech('重力の位置エネルギー', 'U = mgh'),
      mech('弾性エネルギー', 'U = ½kx²', 'ばね定数 k のばねが x 伸びたときの弾性力による位置エネルギーは？'),
    ],
  },
  {
    id: 'momentum',
    label: '運動量と力積',
    members: [
      mech('運動量', 'p = mv'),
      mech('力積', 'FΔt'),
      mech('運動量の変化と力積', "mv′−mv = FΔt"),
      mech('反発係数 e', 'e = −(v₁′−v₂′)/(v₁−v₂)'),
      mech('運動量保存', "m₁v₁+m₂v₂ = m₁v₁′+m₂v₂′"),
    ],
  },
  {
    id: 'circular',
    label: '等速円運動',
    members: [
      mech('円運動の周期 T', 'T = 2π/ω'),
      mech('円運動の速さ', 'v = rω'),
      mech('向心加速度', 'a = v²/r'),
      mech('向心力', 'F = mv²/r'),
      mech('回転数 n', 'n = 1/T'),
    ],
  },
  {
    id: 'shm',
    label: '単振動',
    members: [
      mech('ばね振り子の周期', 'T = 2π√(m/k)'),
      mech('単振り子の周期', 'T = 2π√(l/g)'),
      mech('単振動の変位', 'x = A sinωt'),
      mech('単振動の最大の速さ', 'Aω'),
      mech('単振動の最大の加速度', 'Aω²'),
      mech('単振動の復元力', 'F = −Kx'),
    ],
  },
  {
    id: 'gravity',
    label: '万有引力',
    members: [
      mech('万有引力', 'F = GMm/r²'),
      mech('万有引力のエネルギー', 'U = −GMm/r', '万有引力による位置エネルギーは？（無限遠を基準）'),
      mech('地表の重力加速度 g', 'g = GM/R²'),
      mech('第一宇宙速度', '√(gR)'),
      mech('第二宇宙速度', '√(2gR)'),
      mech('ケプラーの第 3 法則', 'T²/a³ = 一定'),
      mech('ケプラーの第 2 法則', '面積速度 ½rv sinθ = 一定'),
    ],
  },
  {
    id: 'rigid',
    label: '剛体',
    members: [
      mech('力のモーメント', 'M = Fl（l はうでの長さ）'),
      mech('重心の座標', 'x_G = (m₁x₁+m₂x₂)/(m₁+m₂)'),
      mech('偶力のモーメント', 'Fa（a は 2 力の作用線の距離）'),
      mech('剛体のつり合い', '力の和 = 0 かつ 力のモーメントの和 = 0'),
    ],
  },
  {
    id: 'gas',
    label: '気体の法則と分子運動',
    members: [
      heat('状態方程式', 'pV = nRT'),
      heat('ボイル・シャルル', 'pV/T = 一定'),
      heat('分子の運動エネルギー', '½m⟨v²⟩ = (3/2)kT', '気体分子 1 個の運動エネルギーの平均は？'),
      heat('二乗平均速度', '√(3RT/M)（M はモル質量 kg/mol）'),
      heat('ボルツマン定数 k', 'k = R/N_A'),
    ],
  },
  {
    id: 'thermo',
    label: '熱力学',
    members: [
      heat('熱量', 'Q = mcΔT'),
      heat('熱容量', 'C = mc'),
      heat('熱力学第一法則', 'ΔU = Q+W（W は気体がされた仕事）'),
      heat('内部エネルギー', 'U = (3/2)nRT', '単原子分子理想気体の内部エネルギーは？'),
      heat('定圧変化の仕事', 'W′ = pΔV', '定圧変化で気体が外部にする仕事は？'),
      heat('Cᵥ（単原子分子）', '(3/2)R'),
      heat('マイヤーの関係', 'Cₚ = Cᵥ+R'),
      heat('熱効率', 'e = W/Q₁（Q₁ は吸収した熱）'),
      heat('ポアソンの法則', 'pVᵞ = 一定（断熱変化）'),
    ],
  },
  {
    id: 'wave',
    label: '波の基本',
    members: [
      wave('波の速さ', 'v = fλ'),
      wave('振動数と周期', 'f = 1/T'),
      wave('正弦波の式', 'y = A sin2π(t/T − x/λ)', '原点が y = A sin(2πt/T) で振動し、x の正の向きに進む波の式は？'),
      wave('弦を伝わる波の速さ', 'v = √(S/ρ)（S 張力、ρ 線密度）'),
      wave('空気中の音速', 'V = 331.5+0.6t（t は ℃）'),
    ],
  },
  {
    id: 'standing',
    label: '弦と気柱の固有振動',
    members: [
      wave('弦の固有振動数', 'f = nv/(2L)（両端が節）'),
      wave('閉管の固有振動数', 'f = (2m−1)V/(4L)'),
      wave('開管の固有振動数', 'f = nV/(2L)（両端が腹）'),
      wave('共鳴点の間隔', 'λ/2', '気柱の共鳴で、隣り合う共鳴点の間隔は？'),
    ],
  },
  {
    id: 'doppler',
    label: 'ドップラー効果とうなり',
    members: [
      wave('音源が近づく', "f′ = Vf/(V−v)", '音源が速さ v で近づくとき、聞こえる振動数は？（音速 V）'),
      wave('音源が遠ざかる', "f′ = Vf/(V+v)", '音源が速さ v で遠ざかるとき、聞こえる振動数は？（音速 V）'),
      wave('観測者が近づく', "f′ = (V+u)f/V", '観測者が速さ u で近づくとき、聞こえる振動数は？（音速 V）'),
      wave('観測者が遠ざかる', "f′ = (V−u)f/V", '観測者が速さ u で遠ざかるとき、聞こえる振動数は？（音速 V）'),
      wave('うなりの回数', '|f₁−f₂|', '1 秒あたりのうなりの回数は？'),
    ],
  },
  {
    id: 'refraction',
    label: '屈折とレンズ',
    members: [
      wave('屈折の法則', 'n₁sinθ₁ = n₂sinθ₂'),
      wave('絶対屈折率', 'n = c/v'),
      wave('臨界角', 'sinθ₀ = 1/n', '屈折率 n の媒質から空気へ進む光の臨界角 θ₀ は？'),
      wave('レンズの式', '1/a+1/b = 1/f'),
      wave('レンズの倍率', '|b/a|'),
    ],
  },
  {
    id: 'interference',
    label: '光の干渉',
    members: [
      wave('ヤングの実験の明線', 'dx/L = mλ'),
      wave('明線の間隔', 'Δx = Lλ/d', 'ヤングの実験で、隣り合う明線の間隔は？'),
      wave('回折格子の明線', 'd sinθ = mλ'),
      wave('光路長', 'nl（屈折率 × 距離）'),
      wave('反射による位相のずれ', '屈折率の大きい媒質で反射すると π ずれる'),
    ],
  },
  {
    id: 'field',
    label: '電場と電位',
    members: [
      em('クーロンの法則', 'F = kq₁q₂/r²'),
      em('点電荷の電場', 'E = kQ/r²'),
      em('点電荷の電位', 'V = kQ/r'),
      em('一様な電場と電位差', 'V = Ed'),
      em('電場から受ける力', 'F = qE'),
      em('電位差と仕事', 'W = qV', '電荷 q が電位差 V だけ移動するとき、静電気力がする仕事は？'),
      em('電気力線の総数', '4πkQ'),
    ],
  },
  {
    id: 'capacitor',
    label: 'コンデンサー',
    members: [
      em('電気量 Q', 'Q = CV'),
      em('平行板の電気容量', 'C = εS/d'),
      em('静電エネルギー', 'U = ½CV²'),
      em('並列の合成容量', 'C = C₁+C₂'),
      em('直列の合成容量', '1/C = 1/C₁+1/C₂'),
    ],
  },
  {
    id: 'circuit',
    label: '直流回路',
    members: [
      em('オームの法則', 'V = RI'),
      em('抵抗率と抵抗', 'R = ρl/S'),
      em('消費電力', 'P = IV'),
      em('ジュール熱', 'Q = RI²t'),
      em('直列の合成抵抗', 'R = R₁+R₂'),
      em('並列の合成抵抗', '1/R = 1/R₁+1/R₂'),
      em('電池の端子電圧', 'V = E−rI（r は内部抵抗）'),
    ],
  },
  {
    id: 'magnetic',
    label: '電流がつくる磁場',
    members: [
      em('直線電流の磁場', 'H = I/(2πr)'),
      em('円形電流の中心の磁場', 'H = I/(2r)'),
      em('ソレノイドの磁場', 'H = nI（n は 1 m あたりの巻数）'),
      em('磁束密度', 'B = μH'),
      em('磁束', 'Φ = BS'),
    ],
  },
  {
    id: 'lorentz',
    label: '磁場から受ける力',
    members: [
      em('ローレンツ力', 'f = qvB'),
      em('電流が受ける力', 'F = IBl'),
      em('磁場中の円運動の半径', 'r = mv/(qB)'),
      em('磁場中の円運動の周期', 'T = 2πm/(qB)'),
      em('平行電流間の力', 'F/l = μI₁I₂/(2πr)', '平行な 2 本の直線電流が及ぼし合う、長さ l あたりの力は？'),
    ],
  },
  {
    id: 'induction',
    label: '電磁誘導',
    related: ['laws-em'],
    members: [
      em('ファラデーの法則', 'V = −N·ΔΦ/Δt'),
      em('磁場中を動く導体棒', 'V = vBl'),
      em('自己誘導', 'V = −L·ΔI/Δt'),
      em('コイルのエネルギー', 'U = ½LI²'),
      em('相互誘導', 'V₂ = −M·ΔI₁/Δt'),
    ],
  },
  {
    id: 'ac',
    label: '交流',
    members: [
      em('実効値', 'Vₑ = V₀/√2'),
      em('誘導リアクタンス', 'ωL'),
      em('容量リアクタンス', '1/(ωC)'),
      em('共振周波数', 'f = 1/(2π√(LC))'),
      em('変圧器', 'V₁:V₂ = N₁:N₂'),
      em('抵抗の平均消費電力', 'VₑIₑ'),
    ],
  },
  {
    id: 'photon',
    label: '光の粒子性',
    members: [
      atom('光子のエネルギー', 'E = hν'),
      atom('光子の運動量', 'p = h/λ'),
      atom('光電効果', '½mv²(最大) = hν−W'),
      atom('限界振動数', 'ν₀ = W/h'),
      atom('X線の最短波長', 'λ₀ = hc/(eV)'),
      atom('ブラッグの条件', '2d sinθ = nλ'),
    ],
  },
  {
    id: 'atom',
    label: '原子の構造',
    members: [
      atom('ド・ブロイ波長', 'λ = h/(mv)'),
      atom('ボーアの量子条件', 'mvr = nh/(2π)'),
      atom('振動数条件', "hν = Eₙ−Eₙ′"),
      atom('水素原子の準位 Eₙ', 'Eₙ = −13.6/n² eV'),
      atom('質量とエネルギー', 'E = mc²'),
    ],
  },
  {
    id: 'decay',
    label: '放射性崩壊',
    members: [
      atom('α崩壊', '質量数 −4・原子番号 −2'),
      atom('β崩壊', '原子番号 +1（質量数は不変）'),
      atom('γ崩壊', '質量数・原子番号とも不変'),
      atom('半減期 T', 'N = N₀(1/2)^(t/T)'),
    ],
  },
  {
    id: 'unit-mech',
    label: '力学・熱の単位',
    members: [
      unit('N（力）', 'kg·m/s²'),
      unit('J（エネルギー）', 'N·m'),
      unit('W（仕事率）', 'J/s'),
      unit('Pa（圧力）', 'N/m²'),
      unit('Hz（振動数）', '1/s'),
    ],
  },
  {
    id: 'unit-em',
    label: '電磁気の単位',
    members: [
      unit('C（電気量）', 'A·s'),
      unit('V（電圧）', 'J/C'),
      unit('Ω（抵抗）', 'V/A'),
      unit('F（電気容量）', 'C/V'),
      unit('Wb（磁束）', 'V·s'),
      unit('T（磁束密度）', 'Wb/m²'),
      unit('H（インダクタンス）', 'Wb/A'),
    ],
  },
  {
    id: 'const-mech',
    label: '力学・熱の定数',
    members: [
      constant('重力加速度 g', '9.8 m/s²'),
      constant('万有引力定数 G', '6.67×10⁻¹¹ N·m²/kg²'),
      constant('気体定数 R', '8.31 J/(mol·K)'),
      constant('アボガドロ定数', '6.02×10²³ /mol'),
      constant('ボルツマン定数', '1.38×10⁻²³ J/K'),
    ],
  },
  {
    id: 'const-em',
    label: '電磁気・原子の定数',
    members: [
      constant('真空中の光速 c', '3.00×10⁸ m/s'),
      constant('電気素量 e', '1.60×10⁻¹⁹ C'),
      constant('プランク定数 h', '6.63×10⁻³⁴ J·s'),
      constant('電子の質量', '9.11×10⁻³¹ kg'),
      constant('陽子の質量', '1.67×10⁻²⁷ kg'),
      constant('クーロンの法則の k₀', '8.99×10⁹ N·m²/C²'),
      constant('真空の透磁率 μ₀', '4π×10⁻⁷ N/A²'),
    ],
  },
  {
    id: 'laws-mech',
    label: '運動の法則',
    related: ['force', 'energy'],
    members: [
      law('慣性の法則', '力を受けない物体は静止または等速直線運動を続ける'),
      law('運動の法則', '加速度は力に比例し、質量に反比例する'),
      law('作用反作用の法則', '2 物体が及ぼし合う力は同じ大きさで逆向き'),
      law('力学的エネルギー保存', '保存力だけが仕事をするとき、運動エネルギーと位置エネルギーの和は一定'),
    ],
  },
  {
    id: 'laws-other',
    label: '流体・波・熱の原理',
    members: [
      law('アルキメデスの原理', '浮力は物体が押しのけた流体の重さに等しい'),
      law('パスカルの原理', '密閉した流体の一部に加えた圧力は全体に等しく伝わる'),
      law('ホイヘンスの原理', '波面の各点から素元波が出て、その共通の接面が次の波面になる'),
      law('熱力学第二法則', '熱は自然には低温の物体から高温の物体へ移らない'),
    ],
  },
  {
    id: 'laws-em',
    label: '電流と磁場の法則',
    related: ['induction'],
    members: [
      law('レンツの法則', '誘導電流は磁束の変化を妨げる向きに流れる'),
      law('右ねじの法則', '電流の向きに右ねじを進めると、ねじを回す向きが磁場の向き'),
      law('フレミング左手の法則', '中指が電流、人差し指が磁場、親指が力の向き'),
      law('キルヒホッフ第1法則', '回路の分岐点に流れ込む電流の和 = 流れ出る電流の和'),
      law('キルヒホッフ第2法則', '閉回路で起電力の和 = 電圧降下の和'),
    ],
  },
];

export const physics: Deck = { id: 'physics', name: '物理の公式', prompt: PROMPT, families };
