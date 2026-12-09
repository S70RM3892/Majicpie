import { useMemo, useState } from 'react';
import { decks, type DeckKey } from '../data/decks';
import { faceDebts, weakFaces } from '../stats';
import { cardsOf, Drill, dueCount, masteryOf, Meter, Pips } from '../study';
import { Backdrop } from './Backdrop';

const PAGE = 40;
type Sort = 'default' | 'mastery' | 'weak';
const SORTS: [Sort, string][] = [
  ['default', '並び: 既定'],
  ['mastery', '並び: 習熟度が低い順'],
  ['weak', '並び: 苦手が多い順'],
];
/** 役の定義（engine/yaku.ts の YAKU と同じ形） */
export interface YakuDef {
  name: string;
  pts: number;
  mult?: number;
  tier: number;
  desc: string;
}
const TIERS = ['基本', '良い役', 'ロマン', '役満級'];

/** 役の一覧の章: tier ごとに区切った表 */
function YakuChapter({ yaku }: { yaku: YakuDef[] }) {
  const tiers = [...new Set(yaku.map((y) => y.tier))].sort((a, b) => a - b);
  return (
    <section>
      <h2>役の一覧（{yaku.length} 個）</h2>
      <p className="dim">点は足し算、×の役は最後に掛け算。和了・ドラ以外の役が 1 つ以上ないと和了れない（1 役しばり）。</p>
      {tiers.map((t) => (
        <div key={t} className={`yakuTier t${t}`}>
          <h3>{TIERS[t] ?? `tier ${t}`}</h3>
          <table className="weak yakuTable">
            <tbody>
              {yaku
                .filter((y) => y.tier === t)
                .map((y) => (
                  <tr key={y.name}>
                    <th>{y.name}</th>
                    <td className="pts">
                      {y.pts > 0 && `+${y.pts}`}
                      {y.mult && y.mult !== 1 ? ` ×${y.mult}` : ''}
                    </td>
                    <td className="dim">{y.desc}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      ))}
    </section>
  );
}
const DECKS: [DeckKey, string][] = [
  ['english', '英単語'],
  ['englishHard', '英単語（B2 以上）'],
  ['chemistry', '化学'],
];

/** 和了るための教科書: 勝ち方の手順と、全部の組（面子になる牌の一覧） */
export function Textbook({ deckKey, melds, onExit, yaku }: { deckKey: DeckKey; melds: number; onExit: () => void; yaku?: YakuDef[] }) {
  const [key, setKey] = useState(deckKey);
  const [query, setQuery] = useState('');
  const [weakOnly, setWeakOnly] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const [hide, setHide] = useState(false);
  const [sort, setSort] = useState<Sort>('default');
  /** 特訓の画面を出しているとき、その組の id（空の配列はデッキ全体） */
  const [drill, setDrill] = useState<string[] | null>(null);
  const [tick, setTick] = useState(0);
  const deck = decks[key];
  // 特訓から戻ったら tick が変わり、習熟度を読み直す
  const weak = useMemo(() => (void tick, weakFaces(deck.id)), [deck, tick]);
  const cards = useMemo(() => (void tick, cardsOf(deck.id)), [deck, tick]);
  const debts = useMemo(() => (void tick, faceDebts(deck.id)), [deck, tick]);
  const famMastery = useMemo(() => new Map(deck.families.map((f) => [f.id, masteryOf(f.members.map((m) => m.face), cards)])), [deck, cards]);
  const allMastery = useMemo(() => masteryOf(deck.families.flatMap((f) => f.members.map((m) => m.face)), cards), [deck, cards]);
  const due = useMemo(() => (void tick, dueCount(deck.id)), [deck, tick]);
  const found = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = deck.families.filter((f) => {
      if (weakOnly && !f.members.some((m) => weak.has(m.face))) return false;
      if (!q) return true;
      return f.label.toLowerCase().includes(q) || f.members.some((m) => m.face.toLowerCase().includes(q) || m.answer.toLowerCase().includes(q) || m.kind.includes(q) || (m.q ?? '').includes(q));
    });
    const m = (id: string) => famMastery.get(id) ?? 0;
    const d = (f: (typeof list)[number]) => f.members.reduce((a, x) => a + (debts.get(x.face) ?? 0), 0);
    if (sort === 'mastery') return list.slice().sort((a, b) => m(a.id) - m(b.id));
    if (sort === 'weak') return list.slice().sort((a, b) => d(b) - d(a) || m(a.id) - m(b.id));
    return list;
  }, [deck, query, weakOnly, weak, sort, famMastery, debts]);
  const reset = () => setShown(PAGE);

  if (drill)
    return (
      <Drill
        deckKey={key}
        families={drill.length ? drill : undefined}
        onExit={() => {
          setDrill(null);
          setTick((t) => t + 1);
        }}
      />
    );

  return (
    <main className="home book">
      <Backdrop />
      <button className="quit" onClick={onExit}>
        ← 戻る
      </button>
      <h1 className="logo">和了れる教科書</h1>
      {yaku && yaku.length > 0 && <YakuChapter yaku={yaku} />}

      <section>
        <h2>1. 和了の形</h2>
        <div className="shape">
          {Array.from({ length: melds }, (_, i) => (
            <span key={i} className="blk">
              <i />
              <i />
              <i />
            </span>
          ))}
          <span className="blk pair">
            <i />
            <i />
          </span>
        </div>
        <ul className="rules">
          <li>
            同じ組の牌 3 枚 = <b>面子</b>、2 枚 = <b>雀頭</b>。面子 {melds} つ + 雀頭 1 つで和了。手牌は {3 * melds + 1} 枚。
          </li>
          <li>3 枚は別々の牌でよい。同じ牌 3 枚でなくても、同じ組なら面子になる。順子は無い。</li>
          <li>1 局では、1 つの組につき牌が 4 種 × 2 枚 = 8 枚ある。</li>
        </ul>

        <h2>2. 何を捨てるか</h2>
        <ol className="rules">
          <li>
            <b>孤立牌（同じ組が手に 1 枚だけ）から捨てる。</b>面子まで 2 枚要る。2 枚ある組は、あと 1 枚で面子になり、残り 6 枚のどれでもよい。
          </li>
          <li>
            <b>読めない組は切る。</b>ツモもポンもロンも、その牌の問題に正解しないと成立しない。意味を知らない牌で待つと、当たり牌が出ても和了れない。
          </li>
          <li>
            孤立牌どうしなら、<b>河に多く出ている組</b>を先に捨てる。残り枚数が少ない。河の牌は押すと全文が見える。
          </li>
          <li>2 枚の組が雀頭の分より多いときは、どれを面子に伸ばすかを河の枚数で決める。</li>
        </ol>

        <h2>3. 聴牌から和了まで</h2>
        <ul className="rules">
          <li>あと 1 枚で和了の形になると「聴牌」と待ちが表示される。待ちの牌の意味を、出る前に確認しておく。</li>
          <li>待ちの牌を自分で引けばツモ、他人が捨てればロン。どちらも問題に正解して成立する。</li>
          <li>誤答するとツモ牌はその場で捨てられる。それが他人の当たり牌なら放銃になる。</li>
        </ul>

        <h2>4. ポンするか</h2>
        <ul className="rules">
          <li>他人の捨て牌と同じ組が手に 2 枚あればポンできる。1 手進むが、門前の 1000 点を失う。</li>
          <li>山は 1 人あたり {4 + 4 * melds} 回のツモで尽きる。間に合わないと思ったらポンで速度を取る。和了れなければ 0 点だ。</li>
        </ul>

        <h2>5. リーチ</h2>
        <ul className="rules">
          <li>
            <b>条件</b>: ポンをしていない。1 枚捨てれば聴牌になる。1000 点以上持っている。
          </li>
          <li>
            <b>やり方</b>: 「リーチ」を押すと、捨てれば聴牌になる牌が光る。その 1 枚を捨てると宣言になり、1000 点（リーチ棒）を場に出す。
          </li>
          <li>
            <b>得</b>: 和了れば +1000 点。次の自分のツモまでに和了れば「一発」でさらに +500 点。
          </li>
          <li>
            <b>損</b>: 以後は手を変えられない。和了牌以外は自動でツモ切りになり、ポンもできない。他人に和了られると、出したリーチ棒はその人のものになる。
          </li>
          <li>場に残ったリーチ棒（供託）は、次に和了った人が全部取る。流局なら次の局へ持ち越す。</li>
          <li>リーチ中も、和了牌の問題に正解しないと和了れない。待ちの牌の意味を言えない手でリーチしない。</li>
        </ul>

        <h2>6. 点</h2>
        <table className="weak">
          <tbody>
            <tr>
              <th>和了</th>
              <td>1000</td>
              <td className="dim">必ず付く</td>
            </tr>
            <tr>
              <th>門前</th>
              <td>1000</td>
              <td className="dim">ポンを 1 度もしない</td>
            </tr>
            <tr>
              <th>リーチ</th>
              <td>1000</td>
              <td className="dim">宣言して和了</td>
            </tr>
            <tr>
              <th>一発</th>
              <td>500</td>
              <td className="dim">リーチ後、次の自分のツモまでに和了</td>
            </tr>
            <tr>
              <th>ツモ</th>
              <td>500</td>
              <td className="dim">自分で引いて和了。3 人から分けて取る</td>
            </tr>
            <tr>
              <th>全問正解</th>
              <td>500</td>
              <td className="dim">その局で 1 問も間違えない</td>
            </tr>
            <tr>
              <th>速攻</th>
              <td>500</td>
              <td className="dim">{1 + 2 * melds} 巡目までに和了</td>
            </tr>
          </tbody>
        </table>
        <p className="dim">最高は 5000 点（＋場のリーチ棒）。ロンは捨てた 1 人が全額を払う。結局、いちばん効くのは「全部の牌を読めること」だ。下の一覧で覚える。</p>
      </section>

      <section>
        <h2>7. 組の一覧（面子になる牌）</h2>
        <div className="choice">
          {DECKS.map(([k, label]) => (
            <button
              key={k}
              className={k === key ? 'on' : ''}
              onClick={() => {
                setKey(k);
                reset();
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="bookDrill">
          <button className="start" onClick={() => setDrill([])}>
            特訓する
          </button>
          <span className="dim">
            今日の復習 <b>{due}</b> 枚 ・ 習熟度 <b>{Math.round(allMastery * 100)}%</b>
          </span>
          <Meter value={allMastery} />
        </div>
        <div className="tools">
          <input
            type="text"
            value={query}
            placeholder="牌・意味・組の名前で探す"
            onChange={(e) => {
              setQuery(e.target.value);
              reset();
            }}
          />
          <button
            className={weakOnly ? 'on' : ''}
            onClick={() => {
              setWeakOnly(!weakOnly);
              reset();
            }}
          >
            苦手だけ
          </button>
          <button className={hide ? 'on' : ''} onClick={() => setHide(!hide)}>
            答えを隠す
          </button>
          <select
            value={sort}
            aria-label="並べ替え"
            onChange={(e) => {
              setSort(e.target.value as Sort);
              reset();
            }}
          >
            {SORTS.map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <p className="dim">
          {found.length} 組 / 全 {deck.families.length} 組{hide && '。押している間だけ答えが見える'}
        </p>
        <ul className={`fams ${hide ? 'hide' : ''}`}>
          {found.slice(0, shown).map((f) => (
            <li key={f.id}>
              <div className="htop">
                <h3>{f.label}</h3>
                <button className="famDrill" onClick={() => setDrill([f.id, ...(f.related ?? []).filter((r) => deck.families.some((g) => g.id === r))])}>
                  この組を特訓
                </button>
              </div>
              <div className="mhead">
                <Meter value={famMastery.get(f.id) ?? 0} />
                <small>{Math.round((famMastery.get(f.id) ?? 0) * 100)}%</small>
              </div>
              <div className="members">
                {f.members.map((m) => (
                  <button key={m.face} className={weak.has(m.face) ? 'weakOne' : ''}>
                    <b>
                      {m.face}
                      <Pips stage={cards[m.face]?.s ?? 0} />
                    </b>
                    <span>{m.answer}</span>
                  </button>
                ))}
              </div>
            </li>
          ))}
        </ul>
        {found.length > shown && (
          <button className="start alt" onClick={() => setShown(shown + PAGE * 2)}>
            続きを見る（残り {found.length - shown} 組）
          </button>
        )}
      </section>
    </main>
  );
}
