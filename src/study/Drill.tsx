import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { decks, type DeckKey } from '../data/decks';
import { Combo, fx } from '../fx';
import { reward } from '../meta';
import { getPrefs } from '../settings';
import { record, weakFaces } from '../stats';
import { Backdrop } from '../ui/Backdrop';
import { FORMAT_LABELS, FORMATS, famLabels, indexDeck, isMeld, makeQuestion, mixFormat, shuffle, type DeckIndex, type Format, type Question } from './questions';
import { INTERVAL_LABELS, MAX_STAGE, RETRY_GAP, RETRY_MAX, countDue, masteryOf, pickNext, planSession, review, scheduleSummary, type Retry } from './srs';
import { cardsOf, getDrillPrefs, saveCard, setDrillPrefs, type DrillPrefs } from './store';

const DECKS: [DeckKey, string][] = [
  ['english', '英単語'],
  ['englishHard', '英単語（B2 以上）'],
  ['chemistry', '化学'],
];
const COUNTS: [number, string][] = [
  [10, '10 問'],
  [20, '20 問'],
  [30, '30 問'],
  [0, '期限の分ぜんぶ'],
];
const KEYS = ['A', 'B', 'C', 'D', 'E', 'F'];

interface LogEntry {
  face: string;
  fam: string;
  answer: string;
  ok: boolean;
  retry: boolean;
  format: Format;
}

interface Session {
  fresh: string[];
  retry: Retry[];
  /** 出し直すときの形（同じ形でもう一度問う） */
  retryFormat: Record<string, Format>;
  tries: Record<string, number>;
  /** 始めたときの段階（覚えた数を数えるため） */
  before: Record<string, number>;
  planned: number;
  answered: number;
  bag: Format[];
  log: LogEntry[];
  streak: number;
  best: number;
  coins: number;
}

type Answer = { ok: boolean; picked: number | number[] };

/** 出題の候補: 絞り込みの組（+ 近い組）か、デッキの全部。新しい牌は組ごとにまとまって出るよう、組の順をまぜる */
function poolOf(ix: DeckIndex, only?: string[]): string[] {
  const fams = only?.length ? only.map((id) => ix.fams.get(id)).filter((f) => !!f) : shuffle(Math.random, ix.deck.families);
  return [...new Set(fams.flatMap((f) => f.members.map((m) => m.face)))];
}

/** 特訓の画面。families を渡すと、その組の牌だけで特訓する */
export function Drill({ deckKey, onExit, families }: { deckKey: DeckKey; onExit: () => void; families?: string[] }): ReactElement {
  const [key, setKey] = useState<DeckKey>(deckKey);
  const [prefs, setPrefsState] = useState<DrillPrefs>(getDrillPrefs);
  const [phase, setPhase] = useState<'setup' | 'play' | 'done'>('setup');
  const [ses, setSes] = useState<Session | null>(null);
  const [q, setQ] = useState<Question | null>(null);
  const [ans, setAns] = useState<Answer | null>(null);
  const [sel, setSel] = useState<number[]>([]);
  const [tick, setTick] = useState(0);
  const deck = decks[key];
  const ix = useMemo(() => indexDeck(deck), [deck]);
  const only = useMemo(() => (families?.length ? new Set(families) : undefined), [families]);
  const pool = useMemo(() => poolOf(ix, families), [ix, families]);
  const info = useMemo(() => {
    void tick;
    const cards = cardsOf(deck.id);
    const weak = weakFaces(deck.id);
    return {
      due: countDue(pool, cards, Date.now()),
      weak: pool.filter((f) => weak.has(f)).length,
      fresh: pool.filter((f) => !cards[f]).length,
      mastery: masteryOf(pool, cards),
      total: pool.length,
    };
  }, [deck, pool, tick]);
  const rewarded = useRef(false);
  const top = useRef<HTMLElement>(null);
  // 教科書の途中から開いても、画面の先頭から見せる（対局中の教科書は親の層がスクロールする）
  useEffect(() => {
    top.current?.scrollIntoView({ block: 'start' });
  }, [phase]);

  const update = (p: DrillPrefs) => {
    setPrefsState(p);
    setDrillPrefs(p);
  };

  /** 次の問題へ。出すものが無ければ結果へ */
  const advance = useCallback(
    (s: Session) => {
      const cards = cardsOf(deck.id);
      for (;;) {
        const n = pickNext(s.fresh, s.retry, s.answered);
        if (!n) {
          setSes(s);
          setQ(null);
          setPhase('done');
          return;
        }
        let format: Format;
        let bag = s.bag;
        if (n.retry) format = s.retryFormat[n.face] ?? 'meaning';
        else if (prefs.format !== 'mix') format = prefs.format;
        else ({ format, bag } = mixFormat(s.bag, !cards[n.face], Math.random));
        s = { ...s, fresh: n.fresh, retry: n.rest, bag };
        const question = makeQuestion(ix, n.face, format, Math.random, only);
        if (!question) continue;
        setSes(s);
        setQ(question);
        setAns(null);
        setSel([]);
        return;
      }
    },
    [deck, ix, only, prefs.format],
  );

  const start = (faces?: string[]) => {
    const cards = cardsOf(deck.id);
    const fresh = faces ?? planSession(pool, cards, weakFaces(deck.id), Date.now(), prefs.count);
    if (!fresh.length) return;
    rewarded.current = false;
    setPhase('play');
    advance({
      fresh,
      retry: [],
      retryFormat: {},
      tries: {},
      before: Object.fromEntries(fresh.map((f) => [f, cards[f]?.s ?? 0])),
      planned: fresh.length,
      answered: 0,
      bag: [],
      log: [],
      streak: 0,
      best: 0,
      coins: 0,
    });
  };

  const answer = (picked: number | number[]) => {
    if (!q || !ses || ans) return;
    const ok = Array.isArray(picked)
      ? isMeld(
          ix,
          picked.map((i) => (q.format === 'meld' ? q.pieces[i].face : '')),
        )
      : picked === q.correct;
    const now = Date.now();
    const cards = cardsOf(deck.id);
    saveCard(deck.id, q.face, review(cards[q.face], ok, now));
    record(deck.id, q.face, ok);
    const streak = ok ? ses.streak + 1 : 0;
    const got = reward({ t: 'quiz', ok, streak });
    if (!ok) fx('wrong');
    else if (streak >= 3) fx('combo', { text: `${streak}`, power: Math.min(1, streak / 20) });
    else fx('correct');
    const isRetry = (ses.tries[q.face] ?? 0) > 0;
    const tries = { ...ses.tries, [q.face]: (ses.tries[q.face] ?? 0) + 1 };
    const again = !ok && tries[q.face] <= RETRY_MAX;
    setSes({
      ...ses,
      answered: ses.answered + 1,
      tries,
      retry: again ? [...ses.retry, { face: q.face, after: ses.answered + 1 + RETRY_GAP }] : ses.retry,
      retryFormat: { ...ses.retryFormat, [q.face]: q.format },
      planned: ses.planned + (again ? 1 : 0),
      log: [...ses.log, { face: q.face, fam: q.fam, answer: q.def.answer, ok, retry: isRetry, format: q.format }],
      streak,
      best: Math.max(ses.best, streak),
      coins: ses.coins + (got?.coins ?? 0),
    });
    setAns({ ok, picked });
  };

  const next = () => ses && advance(ses);

  /** 途中でやめても、そこまでを結果として見せる */
  const stop = () => {
    if (!ses || ses.answered === 0) {
      setPhase('setup');
      return;
    }
    setPhase('done');
  };

  // 結果を出したら 1 回だけごほうび
  useEffect(() => {
    if (phase !== 'done' || !ses || rewarded.current) return;
    rewarded.current = true;
    const first = ses.log.filter((l) => !l.retry);
    const r = reward({ t: 'drill', correct: first.filter((l) => l.ok).length, total: first.length });
    if (r?.coins) setSes((s) => (s ? { ...s, coins: s.coins + r.coins } : s));
    setTick((t) => t + 1);
  }, [phase, ses]);

  // 正解は設定「自動で進める」なら少し見せてから次へ
  useEffect(() => {
    if (!ans?.ok || !getPrefs().autoNext) return;
    const t = setTimeout(() => ses && advance(ses), 1400);
    return () => clearTimeout(t);
  }, [ans, ses, advance]);

  // キーボード: 1〜4 / A〜D で答える。面子づくりは 1〜6 で選んで Enter。答えたあとは Enter / Space で次へ
  useEffect(() => {
    if (phase !== 'play' || !q) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toUpperCase();
      if (ans) {
        if (k === 'ENTER' || k === ' ' || k === 'ARROWRIGHT') {
          e.preventDefault();
          next();
        }
        return;
      }
      const n = q.format === 'meld' ? 6 : 4;
      let i = '123456'.indexOf(k);
      if (i < 0) i = KEYS.indexOf(k);
      if (i >= 0 && i < n && k.length === 1) {
        e.preventDefault();
        if (q.format === 'meld') toggle(i);
        else answer(i);
      } else if (q.format === 'meld' && k === 'ENTER' && sel.length === 3) {
        e.preventDefault();
        answer(sel);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const toggle = (i: number) => {
    if (ans) return;
    fx('select');
    setSel((s) => (s.includes(i) ? s.filter((x) => x !== i) : s.length >= 3 ? s : [...s, i]));
  };

  return (
    <main ref={top} className={`home drill ${phase} ${getPrefs().fx === 'low' ? 'calm' : ''}`}>
      <Backdrop />
      <button className="quit" onClick={phase === 'play' ? stop : onExit}>
        {phase === 'play' ? '× やめる' : '← 戻る'}
      </button>
      {phase === 'setup' && <Setup {...{ dk: key, setKey, prefs, update, info, families, ix, start }} />}
      {phase === 'play' && ses && q && <Play {...{ ix, q, ans, sel, ses, toggle, answer, next }} />}
      {phase === 'done' && ses && <Result {...{ ix, ses, deckId: deck.id, start, again: () => setPhase('setup'), onExit }} />}
    </main>
  );
}

export function Meter({ value, label }: { value: number; label?: string }) {
  return (
    <span className="meter" title={label}>
      <i style={{ width: `${Math.round(value * 100)}%` }} />
    </span>
  );
}

/** 段階の目盛り（5 つの小さな四角） */
export function Pips({ stage }: { stage: number }) {
  return (
    <small className="pips" aria-label={`段階 ${stage} / ${MAX_STAGE}`} title={`段階 ${stage} / ${MAX_STAGE}`}>
      {Array.from({ length: MAX_STAGE }, (_, i) => (
        <i key={i} className={i < stage ? 'on' : ''} />
      ))}
    </small>
  );
}

function Setup(props: {
  dk: DeckKey;
  setKey: (k: DeckKey) => void;
  prefs: DrillPrefs;
  update: (p: DrillPrefs) => void;
  info: { due: number; weak: number; fresh: number; mastery: number; total: number };
  families?: string[];
  ix: DeckIndex;
  start: () => void;
}) {
  const { prefs, update, info, families, ix } = props;
  const labels = families?.map((id) => ix.fams.get(id)?.label).filter(Boolean);
  const none = prefs.count === 0 && info.due === 0;
  return (
    <>
      <h1 className="logo">特訓</h1>
      <section className="dsetup">
        {labels?.length ? (
          <p className="only sa">
            <b>{labels[0]}</b>
            {labels.length > 1 && <span className="dim"> と近い組 {labels.slice(1).join('・')}</span>}
          </p>
        ) : (
          <div className="sa">
            <h2>デッキ</h2>
            <div className="choice">
              {DECKS.map(([k, label]) => (
                <button key={k} className={k === props.dk ? 'on' : ''} onClick={() => props.setKey(k)}>
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="dstats">
          <div className="due">
            <b>{info.due}</b>
            <small>今日の復習</small>
          </div>
          <div className="weak">
            <b>{info.weak}</b>
            <small>対局の苦手</small>
          </div>
          <div className="new">
            <b>{info.fresh}</b>
            <small>まだ見ていない</small>
          </div>
          <div className="mas">
            <b>{Math.round(info.mastery * 100)}%</b>
            <small>習熟度（{info.total} 枚）</small>
            <Meter value={info.mastery} />
          </div>
        </div>
        <div className="sc">
          <h2>出題の形</h2>
          <div className="choice">
            <button className={prefs.format === 'mix' ? 'on' : ''} onClick={() => update({ ...prefs, format: 'mix' })}>
              混合
            </button>
            {FORMATS.map((f) => (
              <button key={f} className={prefs.format === f ? 'on' : ''} onClick={() => update({ ...prefs, format: f })}>
                {FORMAT_LABELS[f]}
              </button>
            ))}
          </div>
          <h2>問題数</h2>
          <div className="choice">
            {COUNTS.map(([n, label]) => (
              <button key={n} className={prefs.count === n ? 'on' : ''} onClick={() => update({ ...prefs, count: n })}>
                {label}
                {n === 0 && ` (${info.due})`}
              </button>
            ))}
          </div>
        </div>
        <div className="sd">
          <button className="start" disabled={none} onClick={() => props.start()}>
            {none ? '今日の復習は終わり' : '特訓を始める'}
          </button>
          <p className="dim">出る順: 期限が来た牌 → 対局で間違えた牌 → まだ見ていない牌。正解で間隔が伸び（10 分・1 日・3 日・1 週・3 週）、間違えると最初に戻る。キーは 1〜4 / A〜D、次へは Enter。</p>
        </div>
      </section>
    </>
  );
}

/** 牌の表の長さで字の大きさを変える */
function lenClass(text: string): string {
  const n = [...text].length;
  return n > 22 ? 'xlong' : n > 14 ? 'long' : n > 9 ? 'mid' : '';
}

/** 牌を並べる問題は 1 枚が細いので、短めで字を小さくする */
function pieceClass(text: string): string {
  const n = [...text].length;
  return n > 16 ? 'xlong' : n > 11 ? 'long' : n > 7 ? 'mid' : '';
}

function Play(props: { ix: DeckIndex; q: Question; ans: Answer | null; sel: number[]; ses: Session; toggle: (i: number) => void; answer: (p: number | number[]) => void; next: () => void }) {
  const { ix, q, ans, sel, ses } = props;
  const stage = cardsOf(ix.deck.id)[q.face]?.s ?? 0;
  const isRetry = (ses.tries[q.face] ?? 0) > (ans ? 1 : 0);
  const done = ses.answered;
  const fam = ix.fams.get(q.fam)!;
  return (
    <div className={`dplay f-${q.format} ${ans ? (ans.ok ? 'is-ok' : 'is-ng') : ''}`}>
      <header className="dbar">
        <span className="dtag">{FORMAT_LABELS[q.format]}</span>
        {isRetry && <span className="dtag again">もう一度</span>}
        <span className="prog">
          <i style={{ width: `${Math.min(100, (done / Math.max(1, ses.planned)) * 100)}%` }} />
        </span>
        <span className="count">
          {done}/{ses.planned}
        </span>
        <Combo n={ses.streak} />
      </header>
      <section className="dcard" key={`${q.face}-${done - (ans ? 1 : 0)}`}>
        <p className="ask">
          {q.ask}
          <Pips stage={stage} />
        </p>
        {(q.format === 'meaning' || q.format === 'reverse' || q.format === 'family') && (
          <div className="four">
            <div className="prompt">
              <div className={`bigtile ${q.format === 'reverse' ? 'rev' : ''} ${lenClass(q.prompt)}`}>{q.prompt}</div>
              {q.sub && <small className="sub">{q.sub}</small>}
            </div>
            <div className="choices">
              {q.choices.map((c, i) => {
                const st = ans ? (i === q.correct ? 'right' : i === ans.picked ? 'bad' : 'off') : '';
                return (
                  <button key={i} className={st} disabled={!!ans} onClick={() => props.answer(i)}>
                    <i>{i + 1}</i>
                    <span>
                      {c}
                      {ans && q.notes[i] && !(i === q.correct && q.format !== 'family') && <small>{q.format === 'family' ? `例: ${q.notes[i]}` : q.notes[i]}</small>}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
        {(q.format === 'odd' || q.format === 'meld') && (
          <div className={`pieces n${q.pieces.length}`}>
            {q.pieces.map((p, i) => {
              const right = q.format === 'odd' ? i === q.correct : q.correct.includes(i);
              const chosen = q.format === 'odd' ? ans?.picked === i : sel.includes(i);
              const st = ans ? `${right ? 'right' : ''} ${chosen && !right ? 'bad' : ''} ${!right && !chosen ? 'off' : ''}` : chosen ? 'chosen' : '';
              return (
                <button key={i} className={`dpiece ${st}`} disabled={!!ans} onClick={() => (q.format === 'odd' ? props.answer(i) : props.toggle(i))}>
                  <i>{i + 1}</i>
                  <b className={pieceClass(p.face)}>{p.face}</b>
                  {ans && (
                    <small>
                      <em>{ix.fams.get(p.fam)!.label}</em>
                      {p.def.answer}
                    </small>
                  )}
                </button>
              );
            })}
          </div>
        )}
        {q.format === 'meld' && !ans && (
          <button className="dgo mk" disabled={sel.length !== 3} onClick={() => props.answer(sel)}>
            {sel.length === 3 ? '面子にする（Enter）' : `あと ${3 - sel.length} 枚`}
          </button>
        )}
        {ans && <Feedback ix={ix} q={q} ok={ans.ok} famLabel={fam.label} next={props.next} />}
      </section>
    </div>
  );
}

/** 答え合わせ: 正誤、正解、同じ組の仲間 */
function Feedback({ ix, q, ok, famLabel, next }: { ix: DeckIndex; q: Question; ok: boolean; famLabel: string; next: () => void }) {
  const fam = ix.fams.get(q.fam)!;
  const others = famLabels(ix, q.face).filter((l) => l !== famLabel);
  const shown = q.format === 'odd' || q.format === 'meld' ? new Set(q.pieces.map((p) => p.face)) : new Set([q.face]);
  const mates = [...new Map(fam.members.map((m) => [m.face, m])).values()];
  return (
    <div className={`dfb ${ok ? 'ok' : 'ng'}`}>
      <span className="mark">{ok ? '○' : '×'}</span>
      <div className="body">
        <p className="line">
          <b className="w">{q.face}</b>
          <span className="a">{q.def.answer}</span>
        </p>
        <p className="fam">
          組 <b>{famLabel}</b>
          {others.length > 0 && <span className="dim">（ほかに {others.join('・')} にも入る）</span>}
          {!ok && <span className="again">あとでもう一度出る</span>}
        </p>
        <ul className="mates">
          {mates.map((m) => (
            <li key={m.face} className={shown.has(m.face) ? 'hit' : ''}>
              <b>{m.face}</b>
              <span>{m.answer}</span>
            </li>
          ))}
        </ul>
      </div>
      <button className="dgo" autoFocus onClick={next}>
        次へ
      </button>
    </div>
  );
}

function Result(props: { ix: DeckIndex; ses: Session; deckId: string; start: (faces?: string[]) => void; again: () => void; onExit: () => void }) {
  const { ix, ses, deckId } = props;
  const first = ses.log.filter((l) => !l.retry);
  const right = first.filter((l) => l.ok).length;
  const rate = first.length ? right / first.length : 0;
  const cards = cardsOf(deckId);
  const faces = [...new Set(ses.log.map((l) => l.face))];
  const learned = faces.filter((f) => (cards[f]?.s ?? 0) > (ses.before[f] ?? 0)).length;
  const missed = [...new Map(ses.log.filter((l) => !l.ok).map((l) => [l.face, l])).values()];
  const missCount = (f: string) => ses.log.filter((l) => l.face === f && !l.ok).length;
  const plan = scheduleSummary(faces, cards);
  const formats = new Set(ses.log.map((l) => l.format));
  return (
    <>
      <h1 className="logo">特訓の結果</h1>
      <section className="dres">
        <div className="score">
          <div className="rate" style={{ ['--p' as string]: `${Math.round(rate * 100)}` }}>
            <b>{Math.round(rate * 100)}</b>
            <small>% 正解</small>
          </div>
          <div className="nums">
            <p>
              <b>{right}</b> / {first.length} 問（初回の答え）
            </p>
            <p>
              覚えた（段階が上がった） <b>{learned}</b> 枚
            </p>
            <p>
              最大コンボ <b>{ses.best}</b>
              {ses.coins > 0 && (
                <>
                  {' '}
                  ・ コイン <b>+{ses.coins}</b>
                </>
              )}
            </p>
            <p className="dim">出題の形: {[...formats].map((f) => FORMAT_LABELS[f]).join('・')}</p>
          </div>
        </div>
        <h2>次の復習</h2>
        <div className="plan">
          {plan.map((p) => (
            <span key={p.label}>
              {p.label} <b>{p.n}</b> 枚
            </span>
          ))}
          {!plan.length && <span className="dim">なし</span>}
        </div>
        <div className="acts">
          {missed.length > 0 && (
            <button className="start alt" onClick={() => props.start(missed.map((l) => l.face))}>
              間違えた牌だけもう一度
            </button>
          )}
          <button className="start" onClick={props.again}>
            続けて特訓
          </button>
          <button className="start back" onClick={props.onExit}>
            終わる
          </button>
        </div>
        {missed.length > 0 && (
          <>
            <h2>間違えた牌（{missed.length}）</h2>
            <table className="weak miss">
              <tbody>
                {missed.map((l) => (
                  <tr key={l.face}>
                    <th>{l.face}</th>
                    <td>{l.answer}</td>
                    <td className="dim">{ix.fams.get(l.fam)?.label}</td>
                    <td className="dim">×{missCount(l.face)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
        <p className="dim">次の期限: {INTERVAL_LABELS.slice(1).join(' → ')}。期限が来た牌から先に出る。</p>
      </section>
    </>
  );
}
