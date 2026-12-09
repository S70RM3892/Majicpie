import type { Deck, FamilyDef, TileDef } from '../engine/types';

// 化学版の牌。組（面子になる関係）は「同じ性質・同じ分類の物質」。
// 1 つの牌がどの組か迷わないように、組をまたいで当てはまる物質は入れないか、related で同じ局に並べない。

const Q_NAME = 'この物質（イオン）の名称は？';
const name = (face: string, answer: string): TileDef => ({ face, kind: '名称', answer, q: Q_NAME });
const q = (kind: string, question: string) => (face: string, answer: string): TileDef => ({ face, kind, answer, q: question });

const flame = q('炎色', '炎色反応の色は？');
const color = q('色と状態', '常温での色と状態は？');
const ionColor = q('イオンの色', '水溶液中での色は？');
const prep = q('製法', '実験室での製法は？');
const redox = q('酸化還元', '酸化還元反応で変化してできるものは？');
const cell = q('電池', '電池の構成は？');
const process = q('工業', '何をつくる（どうする）製法？');
const crystal = q('結晶', '特徴は？');
const mono = q('糖', '特徴は？');
const di = q('糖', '構成と還元性は？');
const poly = q('糖', '構造・特徴は？');
const amino = q('アミノ酸', '特徴は？');
const monomer = q('原料', '原料（単量体）は？');
const gasTest = q('気体', 'この変化で確かめられる気体は？');
const detect = q('検出', 'この反応で分かる構造（物質）は？');
const reaction = q('有機反応', 'どんな反応？');
const clue = q('構造決定', 'この手がかりから分かることは？');
const formula = q('公式', 'この関係を表す式は？');
const constant = q('定数', 'この量の値は？');

const families: FamilyDef[] = [
  {
    id: 'white',
    label: '白色の沈殿',
    related: ['amphoteric'],
    members: [
      name('AgCl', '塩化銀'),
      name('BaSO₄', '硫酸バリウム'),
      name('CaCO₃', '炭酸カルシウム'),
      name('PbSO₄', '硫酸鉛(II)'),
      name('PbCl₂', '塩化鉛(II)'),
    ],
  },
  {
    id: 'black',
    label: '黒色の固体',
    members: [name('CuS', '硫化銅(II)'), name('PbS', '硫化鉛(II)'), name('Ag₂S', '硫化銀'), name('CuO', '酸化銅(II)'), name('FeS', '硫化鉄(II)')],
  },
  {
    id: 'yellow',
    label: '黄色の沈殿',
    members: [
      name('AgI', 'ヨウ化銀'),
      name('PbCrO₄', 'クロム酸鉛(II)'),
      name('CdS', '硫化カドミウム'),
      name('BaCrO₄', 'クロム酸バリウム'),
      name('PbI₂', 'ヨウ化鉛(II)'),
    ],
  },
  {
    id: 'red',
    label: '赤〜赤褐色の固体',
    members: [name('Fe(OH)₃', '水酸化鉄(III)'), name('Ag₂CrO₄', 'クロム酸銀'), name('Cu₂O', '酸化銅(I)'), name('Fe₂O₃', '酸化鉄(III)')],
  },
  {
    id: 'amphoteric',
    label: '両性酸化物・両性水酸化物',
    related: ['white'],
    members: [name('Al₂O₃', '酸化アルミニウム'), name('ZnO', '酸化亜鉛'), name('Al(OH)₃', '水酸化アルミニウム'), name('Zn(OH)₂', '水酸化亜鉛')],
  },
  {
    id: 'complex',
    label: '錯イオン',
    members: [
      name('[Ag(NH₃)₂]⁺', 'ジアンミン銀(I)イオン'),
      name('[Cu(NH₃)₄]²⁺', 'テトラアンミン銅(II)イオン'),
      name('[Zn(NH₃)₄]²⁺', 'テトラアンミン亜鉛(II)イオン'),
      name('[Fe(CN)₆]³⁻', 'ヘキサシアニド鉄(III)酸イオン'),
      name('[Fe(CN)₆]⁴⁻', 'ヘキサシアニド鉄(II)酸イオン'),
    ],
  },
  {
    id: 'alkali',
    label: 'アルカリ金属',
    members: [flame('Li', '赤'), flame('Na', '黄'), flame('K', '赤紫'), flame('Cs', '青紫')],
  },
  {
    id: 'group2',
    label: '2族元素',
    members: [flame('Mg', '示さない'), flame('Ca', '橙赤'), flame('Sr', '紅（深赤）'), flame('Ba', '黄緑')],
  },
  {
    id: 'halogen',
    label: 'ハロゲンの単体',
    related: ['gas-down'],
    members: [color('F₂', '淡黄色の気体'), color('Cl₂', '黄緑色の気体'), color('Br₂', '赤褐色の液体'), color('I₂', '黒紫色の固体')],
  },
  {
    id: 'gas-water',
    label: '水上置換で集める気体',
    members: [
      prep('H₂', '亜鉛に希硫酸を加える'),
      prep('O₂', '過酸化水素水に酸化マンガン(IV)を加える'),
      prep('NO', '銅に希硝酸を加える'),
      prep('CO', 'ギ酸に濃硫酸を加えて加熱する'),
      prep('N₂', '亜硝酸アンモニウム水溶液を加熱する'),
      prep('CH₄', '酢酸ナトリウムと水酸化ナトリウムを加熱する'),
    ],
  },
  {
    id: 'gas-down',
    label: '下方置換で集める気体',
    related: ['halogen', 'reducer'],
    members: [
      prep('HCl', '塩化ナトリウムに濃硫酸を加えて加熱する'),
      prep('H₂S', '硫化鉄(II)に希硫酸を加える'),
      prep('SO₂', '銅に濃硫酸を加えて加熱する'),
      prep('NO₂', '銅に濃硝酸を加える'),
    ],
  },
  {
    id: 'oxidizer',
    label: '酸化剤',
    members: [
      redox('KMnO₄（酸性）', 'Mn²⁺'),
      redox('K₂Cr₂O₇（酸性）', 'Cr³⁺'),
      redox('濃HNO₃', 'NO₂'),
      redox('希HNO₃', 'NO'),
      redox('熱濃H₂SO₄', 'SO₂'),
    ],
  },
  {
    id: 'reducer',
    label: '還元剤',
    related: ['gas-down'],
    members: [redox('(COOH)₂', 'CO₂'), redox('SnCl₂', 'Sn⁴⁺'), redox('FeSO₄', 'Fe³⁺'), redox('KI', 'I₂'), redox('Na₂S₂O₃', 'S₄O₆²⁻')],
  },
  {
    id: 'cell',
    label: '電池',
    members: [
      cell('ボルタ電池', '負極 Zn・正極 Cu・電解液は希硫酸'),
      cell('ダニエル電池', '負極 Zn と ZnSO₄ 水溶液・正極 Cu と CuSO₄ 水溶液'),
      cell('鉛蓄電池', '負極 Pb・正極 PbO₂・電解液は希硫酸'),
      cell('マンガン乾電池', '負極 Zn・正極 MnO₂・電解液は ZnCl₂ など'),
      cell('燃料電池', '負極 H₂・正極 O₂'),
      cell('リチウムイオン電池', '負極は Li を含む黒鉛・正極は LiCoO₂ など'),
      cell('ニッケル水素電池', '負極は水素吸蔵合金・正極 NiO(OH)・電解液は KOH'),
      cell('酸化銀電池', '負極 Zn・正極 Ag₂O・電解液は KOH'),
      cell('リチウム電池', '負極 Li・正極 MnO₂'),
    ],
  },
  {
    id: 'process',
    label: '工業的製法',
    members: [
      process('ハーバー・ボッシュ法', 'N₂ と H₂ から NH₃（触媒 Fe₃O₄）'),
      process('オストワルト法', 'NH₃ を酸化して HNO₃（触媒 Pt）'),
      process('接触法', 'SO₂ を酸化して濃硫酸（触媒 V₂O₅）'),
      process('アンモニアソーダ法', 'NaCl と CaCO₃ から Na₂CO₃'),
      process('イオン交換膜法', 'NaCl 水溶液の電気分解で NaOH'),
      process('溶融塩電解', 'Al₂O₃ を氷晶石とともに融解し、電気分解で Al'),
      process('クメン法', 'ベンゼンとプロペンからフェノールとアセトン'),
      process('溶鉱炉（製鉄）', '鉄鉱石をコークス（CO）で還元して銑鉄'),
      process('転炉', '銑鉄に酸素を吹き込み炭素を減らして鋼'),
      process('電解精錬（銅）', '粗銅を陽極、純銅を陰極にして電気分解'),
    ],
  },
  {
    id: 'covalent',
    label: '共有結合の結晶',
    related: ['allotrope'],
    members: [
      crystal('ダイヤモンド', '正四面体形の立体網目構造、電気を通さない'),
      crystal('黒鉛', '平面の層状構造、電気を通す'),
      crystal('Si', 'ダイヤモンド型構造の半導体'),
      crystal('SiO₂', '石英・水晶の主成分'),
      crystal('SiC', 'カーボランダム、研磨剤に使う'),
    ],
  },
  {
    id: 'alcohol',
    label: 'アルコール',
    members: [
      name('CH₃OH', 'メタノール'),
      name('C₂H₅OH', 'エタノール'),
      name('CH₃CH(OH)CH₃', '2-プロパノール'),
      name('HOCH₂CH₂OH', 'エチレングリコール'),
      name('C₃H₅(OH)₃', 'グリセリン'),
    ],
  },
  {
    id: 'aldehyde',
    label: 'アルデヒド',
    members: [
      name('HCHO', 'ホルムアルデヒド'),
      name('CH₃CHO', 'アセトアルデヒド'),
      name('C₂H₅CHO', 'プロピオンアルデヒド'),
      name('C₆H₅CHO', 'ベンズアルデヒド'),
    ],
  },
  {
    id: 'carboxylic',
    label: '脂肪族カルボン酸',
    members: [name('HCOOH', 'ギ酸'), name('CH₃COOH', '酢酸'), name('C₂H₅COOH', 'プロピオン酸'), name('C₁₇H₃₅COOH', 'ステアリン酸')],
  },
  {
    id: 'ester',
    label: 'エステル',
    members: [
      name('CH₃COOC₂H₅', '酢酸エチル'),
      name('CH₃COOCH₃', '酢酸メチル'),
      name('HCOOCH₃', 'ギ酸メチル'),
      name('HCOOC₂H₅', 'ギ酸エチル'),
    ],
  },
  {
    id: 'phenol',
    label: 'フェノール類',
    members: [
      name('C₆H₅OH', 'フェノール'),
      name('C₆H₄(CH₃)OH', 'クレゾール'),
      name('C₁₀H₇OH', 'ナフトール'),
      name('C₆H₄(OH)COOH', 'サリチル酸'),
    ],
  },
  {
    id: 'arene',
    label: '芳香族炭化水素',
    members: [
      name('C₆H₆', 'ベンゼン'),
      name('C₆H₅CH₃', 'トルエン'),
      name('C₆H₄(CH₃)₂', 'キシレン'),
      name('C₁₀H₈', 'ナフタレン'),
      name('C₆H₅CH=CH₂', 'スチレン'),
    ],
  },
  {
    id: 'aromatic-n',
    label: '窒素を含む芳香族化合物',
    members: [
      name('C₆H₅NH₂', 'アニリン'),
      name('C₆H₅NO₂', 'ニトロベンゼン'),
      name('C₆H₅NHCOCH₃', 'アセトアニリド'),
      name('C₆H₅N₂Cl', '塩化ベンゼンジアゾニウム'),
    ],
  },
  {
    id: 'mono',
    label: '単糖',
    members: [
      mono('グルコース', '六炭糖のアルドース（ブドウ糖）'),
      mono('フルクトース', '六炭糖のケトース（果糖）'),
      mono('ガラクトース', '六炭糖のアルドース、ラクトースの構成成分'),
      mono('リボース', '五炭糖、RNA の構成成分'),
    ],
  },
  {
    id: 'di',
    label: '二糖',
    members: [
      di('マルトース', 'α-グルコース 2 分子（1位と4位で結合）、還元性あり'),
      di('スクロース', 'グルコースとフルクトース、還元性なし'),
      di('ラクトース', 'ガラクトースとグルコース、還元性あり'),
      di('セロビオース', 'β-グルコース 2 分子、還元性あり'),
      di('トレハロース', 'α-グルコース 2 分子（1位どうしで結合）、還元性なし'),
    ],
  },
  {
    id: 'poly',
    label: '多糖',
    members: [
      poly('アミロース', 'α-グルコースが直鎖状に結合、らせん構造'),
      poly('アミロペクチン', 'α-グルコースの鎖に枝分かれ（1位と6位の結合）がある'),
      poly('セルロース', 'β-グルコースが直線状に結合'),
      poly('グリコーゲン', '動物の貯蔵多糖、枝分かれが非常に多い'),
    ],
  },
  {
    id: 'amino',
    label: 'α-アミノ酸',
    members: [
      amino('グリシン', '不斉炭素原子をもたない'),
      amino('アラニン', '側鎖がメチル基'),
      amino('グルタミン酸', '酸性アミノ酸（側鎖にカルボキシ基）'),
      amino('リシン', '塩基性アミノ酸（側鎖にアミノ基）'),
      amino('システイン', '硫黄を含む（側鎖に −SH）'),
      amino('フェニルアラニン', '側鎖が −CH₂−C₆H₅（ベンゼン環）'),
      amino('チロシン', '側鎖にフェノール性 −OH をもつ'),
      amino('セリン', '側鎖が −CH₂OH'),
    ],
  },
  {
    id: 'vinyl',
    label: '付加重合でつくる合成樹脂',
    related: ['functional'],
    members: [
      monomer('ポリエチレン', 'エチレン'),
      monomer('ポリプロピレン', 'プロペン'),
      monomer('ポリ塩化ビニル', '塩化ビニル'),
      monomer('ポリスチレン', 'スチレン'),
      monomer('ポリ酢酸ビニル', '酢酸ビニル'),
      monomer('ポリメタクリル酸メチル', 'メタクリル酸メチル'),
    ],
  },
  {
    id: 'fiber',
    label: '合成繊維',
    members: [
      monomer('ナイロン66', 'アジピン酸とヘキサメチレンジアミン'),
      monomer('ナイロン6', 'ε-カプロラクタム（開環重合）'),
      monomer('ポリエチレンテレフタラート', 'テレフタル酸とエチレングリコール'),
      monomer('ビニロン', 'ポリビニルアルコールをアセタール化'),
      monomer('アラミド繊維', 'テレフタル酸ジクロリドと p-フェニレンジアミン'),
      monomer('アクリル繊維', 'アクリロニトリル'),
    ],
  },
  {
    id: 'rubber',
    label: '合成ゴム',
    members: [
      monomer('ブタジエンゴム', '1,3-ブタジエン'),
      monomer('クロロプレンゴム', 'クロロプレン'),
      monomer('スチレン-ブタジエンゴム', 'スチレンと 1,3-ブタジエン'),
      monomer('アクリロニトリル-ブタジエンゴム', 'アクリロニトリルと 1,3-ブタジエン'),
      monomer('イソプレンゴム', 'イソプレン'),
    ],
  },
  {
    id: 'thermoset',
    label: '熱硬化性樹脂',
    members: [
      monomer('フェノール樹脂', 'フェノールとホルムアルデヒド'),
      monomer('尿素樹脂', '尿素とホルムアルデヒド'),
      monomer('メラミン樹脂', 'メラミンとホルムアルデヒド'),
      monomer('アルキド樹脂', '無水フタル酸とグリセリン'),
    ],
  },
  {
    id: 'lattice',
    label: '結晶の単位格子',
    members: [
      crystal('体心立方格子', '配位数 8・充填率 約 68%'),
      crystal('面心立方格子', '配位数 12・単位格子に原子 4 個'),
      crystal('六方最密構造', '配位数 12・層が ABAB… と重なる'),
      crystal('塩化ナトリウム型', '陽イオン・陰イオンとも配位数 6'),
    ],
  },
  {
    id: 'allotrope',
    label: '同素体（C 以外）',
    related: ['covalent'],
    members: [
      color('黄リン', '淡黄色のろう状の固体'),
      color('赤リン', '赤褐色の粉末'),
      color('斜方硫黄', '黄色の塊状の結晶'),
      color('単斜硫黄', '黄色の針状の結晶'),
      color('ゴム状硫黄', '弾性のある無定形の固体'),
      color('O₃', '淡青色の気体'),
    ],
  },
  {
    id: 'ion-color',
    label: '水溶液中で色のついたイオン',
    members: [
      ionColor('Cu²⁺', '青色'),
      ionColor('Fe²⁺', '淡緑色'),
      ionColor('Fe³⁺', '黄褐色'),
      ionColor('Ni²⁺', '緑色'),
      ionColor('Mn²⁺', '淡桃色（ほぼ無色）'),
      ionColor('MnO₄⁻', '赤紫色'),
      ionColor('CrO₄²⁻', '黄色'),
      ionColor('Cr₂O₇²⁻', '橙赤色'),
    ],
  },
  {
    id: 'gas-test',
    label: '気体の検出',
    members: [
      gasTest('石灰水が白く濁る', 'CO₂'),
      gasTest('濃塩酸を近づけ白煙', 'NH₃'),
      gasTest('NH₃を近づけ白煙', 'HCl'),
      gasTest('酢酸鉛(II)紙が黒変', 'H₂S'),
      gasTest('空気に触れ赤褐色に', 'NO'),
      gasTest('線香が炎を上げて燃焼', 'O₂'),
      gasTest('点火でポンと燃える', 'H₂'),
      gasTest('無水CuSO₄が青変', 'H₂O'),
    ],
  },
  {
    id: 'detect',
    label: '官能基の検出反応',
    related: ['detect-protein', 'clue'],
    members: [
      detect('銀鏡反応', 'ホルミル基 −CHO（還元性）'),
      detect('ヨードホルム反応', 'CH₃CO−R か CH₃CH(OH)−R の構造'),
      detect('FeCl₃で呈色', 'フェノール性 −OH'),
      detect('さらし粉で赤紫', 'アニリン'),
      detect('臭素水の脱色', 'C=C などの不飽和結合'),
      detect('Na で H₂ 発生', '−OH または −COOH'),
    ],
  },
  {
    id: 'detect-protein',
    label: 'タンパク質の検出反応',
    related: ['detect'],
    members: [
      detect('ニンヒドリン反応', 'アミノ基（アミノ酸）'),
      detect('ビウレット反応', 'ペプチド結合 2 つ以上（トリペプチド以上）'),
      detect('キサントプロテイン反応', 'ベンゼン環（芳香族アミノ酸）'),
      detect('硫黄の検出反応', '硫黄（システインなど）'),
    ],
  },
  {
    id: 'aromatic-rx',
    label: '芳香族の反応',
    related: ['group-rx'],
    members: [
      reaction('ニトロ化', '濃硝酸と濃硫酸でベンゼン環に −NO₂'),
      reaction('スルホン化', '濃硫酸でベンゼン環に −SO₃H'),
      reaction('塩素化（Fe触媒）', '鉄を触媒に Cl₂ と置換してクロロベンゼン'),
      reaction('ベンゼンへの付加', '光を当てて Cl₂ が付加しヘキサクロロシクロヘキサン'),
      reaction('ジアゾ化', 'アニリンに NaNO₂ と HCl を低温（5 ℃以下）で反応'),
      reaction('ジアゾカップリング', 'ジアゾニウム塩とナトリウムフェノキシドでアゾ化合物'),
    ],
  },
  {
    id: 'group-rx',
    label: '官能基の変換',
    related: ['aromatic-rx'],
    members: [
      reaction('エステル化', 'カルボン酸とアルコールが脱水縮合'),
      reaction('けん化', 'エステルを強塩基で加水分解'),
      reaction('アセチル化', '無水酢酸で −OH や −NH₂ に CH₃CO− を導入'),
      reaction('分子内脱水', '濃硫酸と加熱しアルコールからアルケン（エタノールは約 170 ℃）'),
      reaction('分子間脱水', '濃硫酸と加熱しアルコール 2 分子からエーテル（エタノールは約 130 ℃）'),
    ],
  },
  {
    id: 'clue',
    label: '構造決定の手がかり',
    related: ['detect'],
    members: [
      clue('NaHCO₃に溶ける', '炭酸より強い酸（カルボン酸など）'),
      clue('塩酸に溶ける', '塩基性の化合物（アニリンなどのアミン）'),
      clue('不斉炭素原子をもつ', '鏡像異性体が存在する'),
      clue('シス-トランス異性', 'C=C の両端の炭素にそれぞれ異なる原子団'),
      clue('加熱で酸無水物', '近い位置に −COOH が 2 つ（マレイン酸・フタル酸）'),
      clue('酸化でアルデヒド', '第一級アルコール'),
      clue('酸化でケトン', '第二級アルコール'),
      clue('酸化されにくいアルコール', '第三級アルコール'),
    ],
  },
  {
    id: 'functional',
    label: '機能性高分子',
    related: ['vinyl'],
    members: [
      monomer('陽イオン交換樹脂', 'スチレンと p-ジビニルベンゼン（のちにスルホン化）'),
      monomer('吸水性高分子', 'アクリル酸ナトリウム'),
      monomer('ポリ乳酸', '乳酸'),
      monomer('ポリアセチレン', 'アセチレン'),
    ],
  },
  {
    id: 'formula',
    label: '理論化学の公式',
    members: [
      formula('気体の状態方程式', 'pV = nRT'),
      formula('ボイル・シャルル', 'pV/T = 一定'),
      formula('浸透圧', 'Π = cRT（c はモル濃度）'),
      formula('沸点上昇度', 'Δt = K·m（m は質量モル濃度）'),
      formula('pH の定義', 'pH = −log₁₀[H⁺]'),
      formula('弱酸の [H⁺]', '[H⁺] = √(cKₐ)'),
      formula('弱酸の電離度', 'α = √(Kₐ/c)'),
      formula('分圧', '全圧 × モル分率'),
    ],
  },
  {
    id: 'constant',
    label: '化学の定数',
    members: [
      constant('アボガドロ定数', '6.02×10²³ /mol'),
      constant('ファラデー定数', '9.65×10⁴ C/mol'),
      constant('気体定数', '8.31×10³ Pa·L/(K·mol)'),
      constant('水のイオン積(25℃)', '1.0×10⁻¹⁴ (mol/L)²'),
      constant('標準状態のモル体積', '22.4 L/mol'),
      constant('1 atm', '1.013×10⁵ Pa'),
      constant('絶対零度', '−273 ℃'),
      constant('電気素量', '1.60×10⁻¹⁹ C'),
    ],
  },
];

export const chemistry: Deck = { id: 'chemistry', name: '化学', prompt: Q_NAME, families };
