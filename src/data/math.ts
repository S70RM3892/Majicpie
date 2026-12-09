import type { Deck, FamilyDef, TileDef } from '../engine/types';

// 数学の公式の牌。face = 左辺や公式の名前、answer = 右辺。組は単元。
// 同じ kind の中に、同じ値・同値な式の答えが 2 つ入らないようにしている
// （誤答の選択肢が実は正解、ということが起きないように）。

const PROMPT = 'この式に等しいもの（公式）は？';
const t = (kind: string, question?: string) => (face: string, answer: string, q?: string): TileDef => {
  const qq = q ?? question;
  return qq ? { face, kind, answer, q: qq } : { face, kind, answer };
};

const trig = t('三角');
const geo = t('図形', 'この公式・定理の内容は？');
const expo = t('指数対数');
const seq = t('数列');
const vec = t('ベクトル', '式で表すと？（a, b, c, p, u はベクトル）');
const coord = t('図形と方程式', '式・座標で表すと？');
const alg = t('式と方程式');
const diff = t('微分・極限');
const integ = t('積分');
const count = t('場合の数・整数');
const prob = t('確率');
const cplx = t('複素数');
const val = t('値', '近似値は？');

const families: FamilyDef[] = [
  {
    id: 'addition',
    label: '加法定理',
    members: [
      trig('sin(α+β)', 'sinαcosβ+cosαsinβ'),
      trig('sin(α−β)', 'sinαcosβ−cosαsinβ'),
      trig('cos(α+β)', 'cosαcosβ−sinαsinβ'),
      trig('cos(α−β)', 'cosαcosβ+sinαsinβ'),
      trig('tan(α+β)', '(tanα+tanβ)/(1−tanαtanβ)'),
      trig('tan(α−β)', '(tanα−tanβ)/(1+tanαtanβ)'),
    ],
  },
  {
    id: 'double',
    label: '2倍角・半角・3倍角',
    members: [
      trig('sin2θ', '2sinθcosθ'),
      trig('cos2θ', 'cos²θ−sin²θ'),
      trig('tan2θ', '2tanθ/(1−tan²θ)'),
      trig('sin²(θ/2)', '(1−cosθ)/2'),
      trig('cos²(θ/2)', '(1+cosθ)/2'),
      trig('tan²(θ/2)', '(1−cosθ)/(1+cosθ)'),
      trig('sin3θ', '3sinθ−4sin³θ'),
      trig('cos3θ', '4cos³θ−3cosθ'),
    ],
  },
  {
    id: 'sum-product',
    label: '積和・和積・合成',
    members: [
      trig('sinαcosβ', '½{sin(α+β)+sin(α−β)}'),
      trig('cosαcosβ', '½{cos(α+β)+cos(α−β)}'),
      trig('sinαsinβ', '−½{cos(α+β)−cos(α−β)}'),
      trig('sinA+sinB', '2sin((A+B)/2)cos((A−B)/2)'),
      trig('cosA+cosB', '2cos((A+B)/2)cos((A−B)/2)'),
      trig('cosA−cosB', '−2sin((A+B)/2)sin((A−B)/2)'),
      trig('asinθ+bcosθ', '√(a²+b²)sin(θ+α)'),
    ],
  },
  {
    id: 'trig-basic',
    label: '三角関数の相互関係',
    members: [
      trig('sin²θ+cos²θ', '1'),
      trig('1+tan²θ', '1/cos²θ'),
      trig('tanθ', 'sinθ/cosθ'),
      trig('sin(π/2−θ)', 'cosθ'),
      trig('cos(π−θ)', '−cosθ'),
      trig('sin(−θ)', '−sinθ'),
    ],
  },
  {
    id: 'triangle',
    label: '三角形の計量',
    members: [
      geo('正弦定理', 'a/sinA = 2R（R は外接円の半径）'),
      geo('余弦定理', 'a² = b²+c²−2bc·cosA'),
      geo('三角形の面積', 'S = ½bc·sinA'),
      geo('ヘロンの公式', 'S = √(s(s−a)(s−b)(s−c))、s = (a+b+c)/2'),
      geo('内接円の半径 r', 'S = ½r(a+b+c)'),
    ],
  },
  {
    id: 'plane-geo',
    label: '平面図形の定理',
    members: [
      geo('中線定理', 'AB²+AC² = 2(AM²+BM²)（M は BC の中点）'),
      geo('角の二等分線', 'BD:DC = AB:AC'),
      geo('方べきの定理', 'PA·PB = PC·PD'),
      geo('メネラウスの定理', '(AF/FB)·(BD/DC)·(CE/EA) = 1（直線が 3 辺を横切る）'),
      geo('円周角の定理', '円周角は同じ弧に対する中心角の半分'),
      geo('三平方の定理', 'a²+b² = c²（c は斜辺）'),
    ],
  },
  {
    id: 'measure',
    label: '弧度法・面積と体積',
    members: [
      geo('扇形の弧の長さ', 'rθ（θ は弧度法）'),
      geo('扇形の面積', '½r²θ（θ は弧度法）'),
      geo('球の体積', '(4/3)πr³'),
      geo('球の表面積', '4πr²'),
      geo('錐の体積', '(1/3)Sh（S は底面積）'),
    ],
  },
  {
    id: 'exponent',
    label: '指数法則',
    members: [
      expo('aᵐ·aⁿ', 'aᵐ⁺ⁿ'),
      expo('(aᵐ)ⁿ', 'aᵐⁿ'),
      expo('(ab)ⁿ', 'aⁿbⁿ'),
      expo('a⁻ⁿ', '1/aⁿ'),
      expo('a^(m/n)', 'ⁿ√(aᵐ)'),
      expo('a⁰（a≠0）', '1'),
    ],
  },
  {
    id: 'logarithm',
    label: '対数の性質',
    members: [
      expo('logₐMN', 'logₐM+logₐN'),
      expo('logₐ(M/N)', 'logₐM−logₐN'),
      expo('logₐMʳ', 'r·logₐM'),
      expo('logₐb（底の変換）', 'logₓb/logₓa'),
      expo('a^(logₐM)', 'M'),
    ],
  },
  {
    id: 'series-sum',
    label: '数列の和',
    members: [
      seq('Σₖ₌₁ⁿ k', 'n(n+1)/2'),
      seq('Σₖ₌₁ⁿ k²', 'n(n+1)(2n+1)/6'),
      seq('Σₖ₌₁ⁿ k³', '{n(n+1)/2}²'),
      seq('Σₖ₌₁ⁿ c', 'nc'),
      seq('Σ 1/(k(k+1))', 'n/(n+1)（k = 1〜n）'),
      seq('等差数列の和', 'n(a+l)/2（l は末項）'),
      seq('等比数列の和', 'a(rⁿ−1)/(r−1)（r≠1）'),
    ],
  },
  {
    id: 'series-term',
    label: '数列の一般項',
    members: [
      seq('等差数列の一般項', 'a+(n−1)d'),
      seq('等比数列の一般項', 'arⁿ⁻¹'),
      seq('階差数列と一般項', 'a₁+Σₖ₌₁ⁿ⁻¹ bₖ（n≥2）'),
      seq('和 Sₙ と一般項', 'Sₙ−Sₙ₋₁（n≥2）'),
      seq('aₙ₊₁ = paₙ+q', 'aₙ₊₁−α = p(aₙ−α)、α = pα+q'),
    ],
  },
  {
    id: 'inner',
    label: 'ベクトルの内積',
    members: [
      vec('内積 a·b', '|a||b|cosθ'),
      vec('成分の内積', 'a₁b₁+a₂b₂'),
      vec('a⊥b の条件', 'a·b = 0（a, b ≠ 0）'),
      vec('|a+b|²', '|a|²+2a·b+|b|²'),
      vec('なす角 cosθ', 'a·b/(|a||b|)'),
    ],
  },
  {
    id: 'position',
    label: '位置ベクトル',
    members: [
      vec('m:n の内分点', '(na+mb)/(m+n)'),
      vec('m:n の外分点', '(−na+mb)/(m−n)'),
      vec('中点', '(a+b)/2'),
      vec('三角形の重心', '(a+b+c)/3'),
      vec('a∥b の条件', 'b = ka（k は実数）'),
    ],
  },
  {
    id: 'space',
    label: '空間の図形',
    members: [
      vec('空間の 2 点間の距離', '√((x₂−x₁)²+(y₂−y₁)²+(z₂−z₁)²)'),
      vec('球面の方程式', '(x−a)²+(y−b)²+(z−c)² = r²'),
      vec('平面の方程式', 'a(x−x₀)+b(y−y₀)+c(z−z₀) = 0（法線 (a, b, c)）'),
      vec('点と平面の距離', '|ax₀+by₀+cz₀+d|/√(a²+b²+c²)'),
      vec('直線のベクトル方程式', 'p = a+tu（u は方向ベクトル）'),
    ],
  },
  {
    id: 'coordinate',
    label: '図形と方程式',
    members: [
      coord('2 点間の距離', '√((x₂−x₁)²+(y₂−y₁)²)'),
      coord('点と直線の距離', '|ax₀+by₀+c|/√(a²+b²)'),
      coord('円の方程式', '(x−a)²+(y−b)² = r²'),
      coord('円の接線', 'x₁x+y₁y = r²', '円 x²+y² = r² 上の点 (x₁, y₁) における接線は？'),
      coord('点を通る直線', 'y−y₁ = m(x−x₁)', '点 (x₁, y₁) を通り傾き m の直線は？'),
      coord('2 直線の垂直', 'm₁m₂ = −1', '傾き m₁, m₂ の 2 直線が垂直になる条件は？'),
    ],
  },
  {
    id: 'conic',
    label: '2 次曲線',
    related: ['parametric'],
    members: [
      coord('楕円の焦点', '(±√(a²−b²), 0)', '楕円 x²/a²+y²/b² = 1（a>b>0）の焦点は？'),
      coord('楕円の接線', 'x₁x/a²+y₁y/b² = 1', '楕円 x²/a²+y²/b² = 1 上の点 (x₁, y₁) における接線は？'),
      coord('双曲線の焦点', '(±√(a²+b²), 0)', '双曲線 x²/a²−y²/b² = 1 の焦点は？'),
      coord('双曲線の漸近線', 'y = ±(b/a)x', '双曲線 x²/a²−y²/b² = 1 の漸近線は？'),
      coord('放物線の焦点', '(p, 0)', '放物線 y² = 4px の焦点は？'),
      coord('放物線の準線', 'x = −p', '放物線 y² = 4px の準線は？'),
    ],
  },
  {
    id: 'parametric',
    label: '媒介変数表示と極座標',
    related: ['conic'],
    members: [
      coord('円の媒介変数表示', 'x = a cosθ, y = a sinθ', '円 x²+y² = a² の媒介変数表示は？'),
      coord('楕円の媒介変数表示', 'x = a cosθ, y = b sinθ', '楕円 x²/a²+y²/b² = 1 の媒介変数表示は？'),
      coord('サイクロイド', 'x = a(θ−sinθ), y = a(1−cosθ)'),
      coord('極座標の r²', 'x²+y²', '極座標 (r, θ) の点の直交座標を (x, y) とすると r² は？'),
      coord('極座標の x', 'r cosθ', '極座標 (r, θ) の点の x 座標は？'),
    ],
  },
  {
    id: 'equation',
    label: '2 次方程式と整式',
    members: [
      alg('解の公式', 'x = (−b±√(b²−4ac))/(2a)', '2 次方程式 ax²+bx+c = 0 の解は？'),
      alg('判別式 D', 'b²−4ac', '2 次方程式 ax²+bx+c = 0 の判別式は？'),
      alg('α+β', '−b/a', 'ax²+bx+c = 0 の 2 解を α, β とすると？'),
      alg('αβ', 'c/a', 'ax²+bx+c = 0 の 2 解を α, β とすると？'),
      alg('放物線の頂点', '(−b/(2a), −(b²−4ac)/(4a))', 'y = ax²+bx+c の頂点は？'),
      alg('剰余の定理', 'P(x) を x−a で割った余りは P(a)'),
      alg('因数定理', 'P(a) = 0 ⇔ P(x) は x−a で割り切れる'),
    ],
  },
  {
    id: 'expand',
    label: '式の展開と因数分解',
    members: [
      alg('(a+b)³', 'a³+3a²b+3ab²+b³'),
      alg('(a−b)³', 'a³−3a²b+3ab²−b³'),
      alg('a³+b³', '(a+b)(a²−ab+b²)'),
      alg('a³−b³', '(a−b)(a²+ab+b²)'),
      alg('(a+b+c)²', 'a²+b²+c²+2ab+2bc+2ca'),
      alg('a³+b³+c³−3abc', '(a+b+c)(a²+b²+c²−ab−bc−ca)'),
      alg('(a+b)ⁿ の一般項', 'ₙCᵣ aⁿ⁻ʳ bʳ'),
    ],
  },
  {
    id: 'deriv',
    label: '微分の公式',
    members: [
      diff('(xⁿ)′', 'nxⁿ⁻¹'),
      diff('(sin x)′', 'cos x'),
      diff('(cos x)′', '−sin x'),
      diff('(tan x)′', '1/cos²x'),
      diff('(eˣ)′', 'eˣ'),
      diff('(log x)′', '1/x'),
      diff('(aˣ)′', 'aˣ log a'),
    ],
  },
  {
    id: 'deriv-rule',
    label: '微分の計算法則',
    members: [
      diff('{f(x)g(x)}′', 'f′(x)g(x)+f(x)g′(x)'),
      diff('{f(x)/g(x)}′', '{f′(x)g(x)−f(x)g′(x)}/{g(x)}²'),
      diff('{f(g(x))}′', 'f′(g(x))·g′(x)'),
      diff('逆関数の微分', 'dy/dx = 1/(dx/dy)'),
      diff('媒介変数の微分', 'dy/dx = (dy/dt)/(dx/dt)'),
    ],
  },
  {
    id: 'deriv-app',
    label: '微分の応用',
    members: [
      diff('平均値の定理', 'f(b)−f(a) = (b−a)f′(c)（a<c<b）'),
      diff('接線の方程式', 'y−f(a) = f′(a)(x−a)'),
      diff('法線の方程式', 'y−f(a) = −(x−a)/f′(a)（f′(a)≠0）'),
      diff('速度 v', 'dx/dt', '数直線上の点の位置が x(t) のとき、速度は？'),
      diff('加速度', 'd²x/dt²', '数直線上の点の位置が x(t) のとき、加速度は？'),
    ],
  },
  {
    id: 'limit',
    label: '極限',
    members: [
      diff('lim[x→0] sinx/x', '1'),
      diff('(1−cosx)/x²', '1/2', 'x→0 のときの極限は？'),
      diff('lim[h→0](1+h)^(1/h)', 'e'),
      diff('lim rⁿ（|r|<1）', '0'),
      diff('Σarⁿ⁻¹（|r|<1）', 'a/(1−r)', '無限等比級数の和は？'),
      diff('f′(a) の定義', 'lim[h→0] {f(a+h)−f(a)}/h'),
    ],
  },
  {
    id: 'integral',
    label: '不定積分の公式',
    members: [
      integ('∫xⁿdx', 'xⁿ⁺¹/(n+1)+C（n≠−1）'),
      integ('∫sin x dx', '−cos x+C'),
      integ('∫cos x dx', 'sin x+C'),
      integ('∫eˣdx', 'eˣ+C'),
      integ('∫(1/x)dx', 'log|x|+C'),
      integ('∫(1/cos²x)dx', 'tan x+C'),
      integ('∫aˣdx', 'aˣ/log a+C'),
    ],
  },
  {
    id: 'integral-rule',
    label: '積分の計算法',
    members: [
      integ('部分積分', '∫f(x)g′(x)dx = f(x)g(x)−∫f′(x)g(x)dx'),
      integ('置換積分', '∫f(g(x))g′(x)dx = ∫f(u)du（u = g(x)）'),
      integ('∫f′(x)/f(x)dx', 'log|f(x)|+C'),
      integ('6 分の 1 公式', '∫[α→β](x−α)(x−β)dx = −(β−α)³/6'),
      integ('偶関数の ∫[−a→a]', '2∫[0→a]f(x)dx'),
      integ('奇関数の ∫[−a→a]', '0'),
      integ('d/dx ∫[a→x]f(t)dt', 'f(x)'),
    ],
  },
  {
    id: 'integral-app',
    label: '積分の応用',
    members: [
      integ('2 曲線の間の面積', '∫[a→b]{f(x)−g(x)}dx（f≥g）'),
      integ('断面積と体積', '∫[a→b]S(x)dx'),
      integ('回転体の体積', 'π∫[a→b]{f(x)}²dx', 'y = f(x) を x 軸のまわりに回転した立体の体積は？'),
      integ('曲線の長さ', '∫[a→b]√(1+{f′(x)}²)dx', '曲線 y = f(x)（a≤x≤b）の長さは？'),
      integ('媒介変数の曲線の長さ', '∫√((dx/dt)²+(dy/dt)²)dt'),
      integ('区分求積法', 'lim (1/n)Σₖ₌₁ⁿ f(k/n) = ∫[0→1]f(x)dx'),
    ],
  },
  {
    id: 'counting',
    label: '場合の数',
    members: [
      count('ₙPᵣ', 'n!/(n−r)!'),
      count('ₙCᵣ', 'n!/{r!(n−r)!}'),
      count('円順列', '(n−1)!'),
      count('じゅず順列', '(n−1)!/2'),
      count('重複順列', 'nʳ'),
      count('同じものを含む順列', 'n!/(p!q!r!)（p+q+r = n）'),
      count('重複組合せ ₙHᵣ', 'ₙ₊ᵣ₋₁Cᵣ'),
      count('パスカルの関係', 'ₙCᵣ = ₙ₋₁Cᵣ₋₁+ₙ₋₁Cᵣ'),
    ],
  },
  {
    id: 'integer',
    label: '整数の性質',
    members: [
      count('約数の個数', '(a+1)(b+1)', 'N = pᵃqᵇ（p, q は異なる素数）の約数の個数は？'),
      count('約数の総和', '(1+p+…+pᵃ)(1+q+…+qᵇ)', 'N = pᵃqᵇ（p, q は異なる素数）の約数の総和は？'),
      count('G と L の関係', 'ab = GL', '自然数 a, b の最大公約数 G と最小公倍数 L の関係は？'),
      count('ユークリッドの互除法', 'a = bq+r のとき a, b の最大公約数 = b, r の最大公約数'),
    ],
  },
  {
    id: 'probability',
    label: '確率',
    members: [
      prob('反復試行の確率', 'ₙCᵣ pʳ(1−p)ⁿ⁻ʳ'),
      prob('条件付き確率 P_A(B)', 'P(A∩B)/P(A)'),
      prob('乗法定理 P(A∩B)', 'P(A)·P_A(B)'),
      prob('余事象の確率', '1−P(A)'),
      prob('和事象 P(A∪B)', 'P(A)+P(B)−P(A∩B)'),
      prob('A, B が独立の条件', 'P(A∩B) = P(A)P(B)'),
    ],
  },
  {
    id: 'distribution',
    label: '確率分布',
    related: ['data'],
    members: [
      prob('期待値 E(X)', 'Σxₖpₖ'),
      prob('分散 V(X)', 'E(X²)−{E(X)}²'),
      prob('標準偏差 σ(X)', '√V(X)'),
      prob('E(aX+b)', 'aE(X)+b'),
      prob('V(aX+b)', 'a²V(X)'),
      prob('二項分布の期待値', 'np'),
      prob('二項分布の分散', 'np(1−p)'),
    ],
  },
  {
    id: 'data',
    label: 'データの分析',
    related: ['distribution'],
    members: [
      prob('平均値 x̄', '(x₁+x₂+…+xₙ)/n'),
      prob('分散 s²', '{(x₁−x̄)²+…+(xₙ−x̄)²}/n'),
      prob('分散（別の式）', '（x² の平均）−（x̄）²'),
      prob('共分散 sₓᵧ', '{(x₁−x̄)(y₁−ȳ)+…+(xₙ−x̄)(yₙ−ȳ)}/n'),
      prob('相関係数 r', 'sₓᵧ/(sₓsᵧ)'),
    ],
  },
  {
    id: 'complex-plane',
    label: '複素数平面',
    related: ['imaginary'],
    members: [
      cplx('ド・モアブルの定理', '(cosθ+i sinθ)ⁿ = cos nθ+i sin nθ'),
      cplx('|z₁z₂|', '|z₁||z₂|'),
      cplx('arg(z₁z₂)', 'arg z₁+arg z₂'),
      cplx('arg(z₁/z₂)', 'arg z₁−arg z₂'),
      cplx('|z|²', 'z·z̄'),
      cplx('z が実数の条件', 'z̄ = z'),
      cplx('z が純虚数の条件', 'z̄ = −z かつ z ≠ 0'),
      cplx('2 点 α, β の距離', '|β−α|'),
    ],
  },
  {
    id: 'imaginary',
    label: '虚数単位と ω',
    related: ['complex-plane'],
    members: [
      cplx('i²', '−1'),
      cplx('1/i', '−i'),
      cplx('(a+bi)(a−bi)', 'a²+b²'),
      cplx('ω³', '1', 'ω が 1 の虚数の 3 乗根のとき、ω³ は？'),
      cplx('ω²+ω+1', '0', 'ω が 1 の虚数の 3 乗根のとき、ω²+ω+1 は？'),
    ],
  },
  {
    id: 'values',
    label: '覚えておく近似値',
    members: [
      val('log₁₀2', '0.3010'),
      val('log₁₀3', '0.4771'),
      val('log₁₀7', '0.8451'),
      val('e', '2.718'),
      val('π', '3.14159'),
      val('√2', '1.41421356'),
      val('√3', '1.7320508'),
      val('√5', '2.2360679'),
    ],
  },
];

export const math: Deck = { id: 'math', name: '数学の公式', prompt: PROMPT, families };
