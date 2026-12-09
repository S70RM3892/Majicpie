import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Backdrop } from './Backdrop';
import { cpuAction, timeoutAction } from '../engine/ai';
import { decks, type DeckKey } from '../data/decks';
import { emblemOf } from '../engine/emblem';
import { bestDiscards, canTsumo, pendingPlayer, playerDistance, riichiDiscards, winPreview } from '../engine/game';
import { waits } from '../engine/hand';
import type { Action, Deck, GameEvent, GameState, RoundResult, Tile, TileDef } from '../engine/types';
import { Banner, Combo, fx, fxAt, YakuReveal } from '../fx';
import { reward } from '../meta';
import { usePrefs } from '../settings';
import { answerCard, Drill, todayMisses } from '../study';
import { DOJO_URL } from '../dojo';
import { DojoDrawer } from './DojoDrawer';
import { Avatar } from './Avatar';
import { PrefsPanel } from './PrefsPanel';
import { Textbook } from './Textbook';

interface Props {
  deck: Deck;
  game: GameState;
  /** 操作を 1 つ適用する（通信対戦では送信もする） */
  apply: (a: Action) => void;
  /** 自分の席 */
  me: number;
  showGroups: boolean;
  /** CPU の席を自分が動かすか */
  drive: boolean;
  /** 通信対戦: 操作待ちがこの時間続いたら、代わりに時間切れの一手を打つ */
  idleMs?: number;
  /** 次の局へ進める・再戦を始められるか（通信対戦ではホストだけ） */
  canAdvance: boolean;
  title?: string;
  /** 席ごとの丸アイコン（無ければ頭文字） */
  avatars?: (string | null)[];
  /** 席ごとの、和了のカットインに出す一枚絵 */
  arts?: (string | null)[];
  onExit: () => void;
  onRestart: () => void;
  /** 観戦: 見るだけで、操作も記録もしない */
  spectate?: boolean;
}

interface Feedback {
  def: TileDef;
  ok: boolean;
  chosen: string;
  label: string;
  purpose: string;
}

type Families = GameState['ctx']['families'];
import { SEAT_COLORS, sidesFor } from './seating';

// 最後に押した場所。正解・誤答・選択の演出を、押した指の下から出す
const lastTap = { x: 0, y: 0, at: -1e9 };
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', (e) => {
    lastTap.x = e.clientX;
    lastTap.y = e.clientY;
    lastTap.at = performance.now();
  }, { capture: true, passive: true });
}
function tapAt(fallback: Element | null | undefined): { x?: number; y?: number } {
  return performance.now() - lastTap.at < 800 ? { x: lastTap.x, y: lastTap.y } : fxAt(fallback);
}
const PURPOSE = { draw: 'ツモ', pon: 'ポン', ron: 'ロン' } as const;
const CUTIN_MS = 3000;
/** 席の色（東から順に） */

/** 牌の上に彫る組の印。筒子の丸・索子の竹・菱の 3 種を、麻雀牌の 3 色（赤・緑・紺）と 1〜3 個の数で描き分ける。 */
const INKS = ['#c5402d', '#1e7a52', '#28407c'];
/** 色弱サポートの 3 色（Okabe–Ito の配色から、朱・黒・青）。色に加えて塗り方でも区別する: 0=塗り 1=白抜き 2=塗り+下線 */
const SAFE_INKS = ['#d55e00', '#1b1f2a', '#0072b2'];
function Emblem({ fam }: { fam: number }) {
  const safe = usePrefs().colorSafe;
  const { shape, ink: k, count: n } = emblemOf(fam);
  const ink = (safe ? SAFE_INKS : INKS)[k];
  const hollow = safe && k === 1;
  const paint = hollow ? { fill: '#f8f2e2', stroke: ink, strokeWidth: 1.8 } : { fill: ink };
  return (
    <svg className="emblem" viewBox={`0 0 ${n * 14} ${safe ? 18 : 14}`} aria-hidden>
      {Array.from({ length: n }, (_, i) => {
        const cx = i * 14 + 7;
        const line = safe && k === 2 && <rect x={cx - 5} y={15.2} width={10} height={2.4} rx={1.2} fill={ink} />;
        if (shape === 0)
          return (
            <g key={i}>
              <circle cx={cx} cy={7} r={5} fill="none" stroke={ink} strokeWidth={2.2} />
              {!hollow && <circle cx={cx} cy={7} r={1.7} fill={ink} />}
              {line}
            </g>
          );
        if (shape === 1)
          return (
            <g key={i}>
              <rect x={cx - 2.7} y={1} width={5.4} height={12} rx={2.3} {...paint} />
              {!hollow && <rect x={cx - 2.7} y={6.2} width={5.4} height={1.6} fill="#f8f2e2" />}
              {line}
            </g>
          );
        return (
          <g key={i}>
            <rect x={cx - 3.9} y={3.1} width={7.8} height={7.8} rx={1.5} {...paint} transform={`rotate(45 ${cx} 7)`} />
            {line}
          </g>
        );
      })}
    </svg>
  );
}

function TileView({
  tile,
  families,
  showGroup,
  small,
  mini,
  reach,
  hinted,
  meaning,
  dora,
  selected,
  marked,
  onClick,
}: {
  tile: Tile;
  families: Families;
  showGroup: boolean;
  small?: boolean;
  selected?: boolean;
  marked?: boolean;
  mini?: boolean;
  reach?: boolean;
  hinted?: boolean;
  meaning?: boolean;
  dora?: boolean;
  onClick?: () => void;
}) {
  const len = tile.def.face.length;
  const cls = ['tile', small && 'small', mini && 'mini', reach && 'reach', hinted && 'hinted', dora && 'dora', selected && 'selected', marked && 'marked', /^[\x20-\x7e]+$/.test(tile.def.face) ? (len > 11 ? 'xlong' : len > 9 ? 'long' : len > 7 ? 'mid' : '') : len > 12 ? 'xlong' : len > 7 ? 'long' : ''].filter(Boolean).join(' ');
  return (
    <button className={cls} onClick={onClick} disabled={!onClick}>
      {showGroup && <Emblem fam={tile.fam} />}
      {!(mini && showGroup) && <span className="face">{mini ? [...tile.def.face][0] : tile.def.face}</span>}
      {meaning && !small && <span className="mean">{tile.def.answer}</span>}
      {showGroup && !small && <span className="group">{families[tile.fam].label}</span>}
    </button>
  );
}

/** スマホの横向きのような、背の低い画面か */
function useCompact(): boolean {
  const query = '(max-height: 500px)';
  const [on, setOn] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const m = matchMedia(query);
    const f = () => setOn(m.matches);
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, []);
  return on;
}

function describe(e: GameEvent, names: string[]): string | null {
  switch (e.t) {
    case 'miss':
      return `${names[e.p]}: 誤答${e.purpose === 'draw' ? 'でツモ切り' : e.purpose === 'pon' ? '、ポン失敗' : '、ロン失敗'}`;
    case 'pon':
      return `${names[e.p]}: ポン`;
    case 'riichi':
      return `${names[e.p]}: リーチ`;
    case 'win':
      return `${names[e.p]}: ${e.type === 'tsumo' ? 'ツモ' : 'ロン'}`;
    case 'exhausted':
      return '流局';
    default:
      return null;
  }
}

/** 和了のカットイン。一枚絵が斜めの帯で画面を横切る。絵が無い人は、色面とアイコンで代わりにする。 */
export function Cutin({ result, name, art, avatar, cpu, onDone }: { result: RoundResult; name: string; art?: string | null; avatar?: string | null; cpu: boolean; onDone: () => void }) {
  const call = result.type === 'tsumo' ? 'ツモ' : 'ロン';
  return (
    <div className={`cutin ${result.type}`} onClick={onDone}>
      <div className="lines" />
      <div className="band">
      <div className="strip">
        {art ? (
          <img className="art" src={art} alt="" />
        ) : (
          <div className="art plain">
            <span className="kanji">和了</span>
            <Avatar src={avatar} name={name} cpu={cpu} className="huge" />
          </div>
        )}
        <div className="shade" />
      </div>
      </div>
      <i className="edge e1" />
      <i className="edge e2" />
      <div className="call">
        {[...call].map((ch, i) => (
          <b key={i} style={{ animationDelay: `${0.38 + i * 0.09}s` }}>
            {ch}
          </b>
        ))}
      </div>
      <div className="plate">
        <Avatar src={avatar} name={name} cpu={cpu} />
        <span className="who">{name}</span>
        <em>+{result.total}</em>
      </div>
      <div className="flash" />
    </div>
  );
}

export function Game({ deck, game, apply: applyAction, me: ME, showGroups, drive, idleMs, canAdvance, title, avatars, arts, onExit, onRestart, spectate }: Props) {
  const cfg = game.cfg;
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [notice, setNotice] = useState('');
  const [callout, setCallout] = useState<{ p: number; text: string; bad: boolean; key: number } | null>(null);
  const [missed, setMissed] = useState<TileDef[]>([]);
  /** 河や副露の牌を押すと、省略された文字を全部見せる */
  const [peek, setPeek] = useState<number | null>(null);
  /** リーチの宣言牌を選んでいる最中 */
  const [reaching, setReaching] = useState(false);
  const [book, setBook] = useState(false);
  /** 今日まちがえた牌の特訓を、対局の画面の上で開く */
  const [missDrill, setMissDrill] = useState(false);
  /** 相手の番の間に、本家の単語道場を横に開く */
  const [dojoOpen, setDojoOpen] = useState(false);
  const deckKey = (Object.keys(decks) as DeckKey[]).find((k) => decks[k] === deck) ?? (Object.keys(decks) as DeckKey[]).find((k) => decks[k].id === deck.id) ?? 'english';
  const [gear, setGear] = useState(false);
  const prefs = usePrefs();
  /** 連続正解（この端末の表示用） */
  const [combo, setCombo] = useState(0);
  const [banner, setBanner] = useState<{ kind: 'riichi' | 'pon' | 'tenpai'; text: string; sub?: string; key: number } | null>(null);
  const compact = useCompact();

  const names = cfg.players.map((p) => p.name);
  const { tiles, families } = game.ctx;
  const me = game.players[ME];
  const pending = pendingPlayer(game);
  const apply = (a: Action) => {
    setSelected(null);
    setPeek(null);
    setReaching(false);
    if (spectate) return;
    applyAction(a);
  };
  const prevPhase = useRef(game.phase);
  const rootRef = useRef<HTMLDivElement>(null);
  // 演出を出す場所: その人の席・副露・いま捨てた牌
  const nPlayers = game.players.length;
  /** 5 人以上の大卓: 1 つの辺に何人も並ぶので、席と河を小さく畳む */
  const big = nPlayers > 4;
  const sides = sidesFor(nPlayers);
  const posOf = (p: number) => sides[(p - ME + nPlayers) % nPlayers];
  const seatEl = (p: number) => rootRef.current?.querySelector(`.seat[data-p="${p}"] .portrait`);
  const meldEl = (p: number) => rootRef.current?.querySelector(p === ME ? '.mine .melds > :last-child' : `.seat[data-p="${p}"] .melds > :last-child`);
  const riverEl = (p: number) => rootRef.current?.querySelector(`.river[data-p="${p}"] .fulls > :last-child`) ?? seatEl(p);
  const applyRef = useRef(apply);
  applyRef.current = apply;

  // 同じ出来事を 2 回演出しない。通信対戦では、同じ局面が何度も届く（自分の操作の反響・再取得・観戦の定期取得）。
  const eventSig = `${game.round}|${game.rng}|${game.wall.length}|${game.phase}|${game.turn}|${game.claims.length}|${game.quiz?.tile ?? ''}|${game.players.map((p) => `${p.hand.length}.${p.discards.length}.${p.melds.length}`).join(',')}|${JSON.stringify(game.events)}`;
  const seenSig = useRef(eventSig);
  useEffect(() => {
    const fresh = seenSig.current !== eventSig;
    seenSig.current = eventSig;
    if (fresh) {
      const text = game.events.map((e) => describe(e, names)).filter(Boolean);
      if (text.length > 0) setNotice(text[text.length - 1]!);
      for (const e of game.events) {
        const mine = 'p' in e && e.p === ME;
        if (e.t === 'riichi') {
          setCallout({ p: e.p, text: 'リーチ', bad: false, key: Date.now() });
          setBanner({ kind: 'riichi', text: 'リーチ', sub: names[e.p], key: Date.now() });
          fx('riichi', { ...fxAt(seatEl(e.p)), power: mine ? 1 : 0.6 });
        }
        if (e.t === 'pon') {
          setCallout({ p: e.p, text: 'ポン', bad: false, key: Date.now() });
          // 帯は自分のポンだけ。他家のポンは、その席の吹き出しと破裂で知らせる
          if (mine) setBanner({ kind: 'pon', text: 'ポン', sub: names[e.p], key: Date.now() });
          const to = fxAt(meldEl(e.p) ?? seatEl(e.p));
          // 取った牌が置いてあった河から、粒が席へ飛ぶ
          const taken = game.lastDiscard && game.lastDiscard.player !== e.p ? game.lastDiscard.player : null;
          const from = taken === null ? {} : fxAt(rootRef.current?.querySelector(`.river[data-p="${taken}"]`));
          fx('pon', { ...to, fromX: from.x, fromY: from.y, power: mine ? 1 : 0.5 });
        }
        if (e.t === 'miss') setCallout({ p: e.p, text: 'ミス', bad: true, key: Date.now() });
        if (e.t === 'discard') fx('discard', { ...fxAt(riverEl(e.p)), power: mine ? 0.7 : 0.25 });
        if (e.t === 'exhausted') fx('drawGame', fxAt(rootRef.current?.querySelector('.felt .console')));
      }
    }
    // 再戦が始まったら、間違えた牌の一覧を空にする
    if (prevPhase.current === 'gameEnd' && game.phase !== 'gameEnd') setMissed([]);
    prevPhase.current = game.phase;
  }, [eventSig, game.phase]);

  useEffect(() => {
    if (!callout) return;
    const id = setTimeout(() => setCallout(null), 1300);
    return () => clearTimeout(id);
  }, [callout]);

  // CPU の手番を進める。自分の解答の結果を見せている間は止める。
  useEffect(() => {
    if (!drive || feedback || pending === null || !cfg.players[pending].isCpu) return;
    const speed = { fast: 0.4, normal: 1, slow: 1.8 }[prefs.cpuSpeed];
    const id = setTimeout(() => applyRef.current(cpuAction(game)), (game.phase === 'quiz' ? 250 : 600) * speed);
    return () => clearTimeout(id);
  }, [game, feedback, drive, prefs.cpuSpeed]);

  // 通信対戦: 操作待ちが長く続いたら、誰かが代わりに進める（同時に送っても、先に届いた 1 つだけが通る）
  useEffect(() => {
    if (!idleMs || game.phase === 'gameEnd') return;
    let delay: number;
    let act: () => Action;
    if (pending === null) [delay, act] = [idleMs * 2 + ME * 1500, () => ({ type: 'next' })];
    else if (cfg.players[pending].isCpu) [delay, act] = [8000 + ME * 2000, () => cpuAction(game)];
    else [delay, act] = [idleMs + (pending === ME ? 0 : 4000 + ME * 1500), () => timeoutAction(game)];
    const id = setTimeout(() => {
      if (pending === ME) setFeedback(null);
      applyRef.current(act());
    }, delay);
    return () => clearTimeout(id);
  }, [game, idleMs]);

  // 道場を開いている間に自分の番が来たら（局が終わっても）卓に戻す
  const myTurnNow = !spectate && pending === ME;
  const dojoPonPass = dojoOpen && !spectate && game.phase === 'claim' && game.claims[0]?.player === ME && game.claims[0].type === 'pon';
  const waiting = !spectate && pending !== null && pending !== ME && game.phase !== 'gameEnd';
  const dojoStatus = game.phase === 'gameEnd' ? '終局' : game.phase === 'roundEnd' ? '局の終わり' : dojoPonPass ? 'ポンは見送り中' : myTurnNow ? 'あなたの番' : pending !== null ? `${names[pending]} の番` : '';
  // 道場を開いている間のポンは見送る（大卓ではポンの機会が多く、そのたびに戻されると道場が進まない）。ロンと自分の手番では戻す
  useEffect(() => {
    if (!dojoPonPass) return;
    const id = setTimeout(() => applyRef.current({ type: 'pass', player: ME }), 250);
    return () => clearTimeout(id);
  }, [dojoPonPass, game]);
  useEffect(() => {
    if (!dojoOpen || !prefs.dojoAutoBack || dojoPonPass) return;
    if (myTurnNow || game.phase === 'roundEnd' || game.phase === 'gameEnd') {
      setDojoOpen(false);
      fx('select', { power: 0.6 });
      try {
        if (prefs.haptics) navigator.vibrate?.([30, 40, 30]);
      } catch {
        // 振動できなくてもよい
      }
    }
  }, [myTurnNow, game.phase, dojoOpen, prefs.dojoAutoBack, dojoPonPass]);

  // 正解の表示は自動で閉じる
  useEffect(() => {
    if (!feedback || (!feedback.ok && !prefs.autoNext)) return;
    const id = setTimeout(() => setFeedback(null), feedback.ok ? 750 : 2200);
    return () => clearTimeout(id);
  }, [feedback, prefs.autoNext]);

  useEffect(() => {
    if (!banner) return;
    const id = setTimeout(() => setBanner(null), 1500);
    return () => clearTimeout(id);
  }, [banner]);

  const quiz = !spectate && game.phase === 'quiz' && game.quiz!.player === ME && !feedback ? game.quiz! : null;
  const answer = (choice: number) => {
    const q = game.quiz!;
    const tile = tiles[q.tile];
    const ok = choice === q.correct;
    // 覚え具合の記録（期限の来た牌か新しい牌に正解すると段階が上がり、スタンプの元になる）
    answerCard(deck.id, tile.def.face, ok, 'game');
    const streak = ok ? combo + 1 : 0;
    setCombo(streak);
    fx(ok ? (streak >= 3 ? 'combo' : 'correct') : 'wrong', { ...tapAt(rootRef.current?.querySelector('.choices')), text: String(streak), power: Math.min(1, 0.4 + streak / 20) });
    reward({ t: 'quiz', ok, streak });
    if (!ok) setMissed((m) => (m.includes(tile.def) ? m : [...m, tile.def]));
    setFeedback({ def: tile.def, ok, chosen: q.choices[choice], label: families[tile.fam].label, purpose: q.purpose });
    apply({ type: 'answer', player: ME, choice });
  };

  // 問題の制限時間: 時間切れは誤答として扱う
  const quizKey = quiz ? `${game.round}.${quiz.tile}.${quiz.purpose}` : null;
  const answerRef = useRef(answer);
  answerRef.current = answer;
  useEffect(() => {
    if (!quizKey || prefs.quizSeconds <= 0) return;
    const id = setTimeout(() => {
      const q = game.quiz!;
      answerRef.current((q.correct + 1) % q.choices.length);
    }, prefs.quizSeconds * 1000);
    return () => clearTimeout(id);
  }, [quizKey, prefs.quizSeconds]);

  const myAct = game.phase === 'act' && game.turn === ME && !feedback;
  const myClaim = game.phase === 'claim' && game.claims[0].player === ME && !feedback ? game.claims[0] : null;
  const need = cfg.melds - me.melds.length;
  const sortKey = (t: number) => (showGroups ? `${String(tiles[t].fam).padStart(2, '0')}${tiles[t].def.face}` : tiles[t].def.face.toLowerCase());
  // ツモ牌は、問題に答えるまで見せない（組の名前が答えの手がかりになる）
  const hidden = game.phase === 'quiz' && game.quiz!.player === ME && game.quiz!.purpose === 'draw' ? game.quiz!.tile : null;
  const hand = me.hand.filter((t) => t !== hidden && (t !== game.drawn || !myAct)).sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
  const drawn = myAct && game.drawn !== null ? game.drawn : null;
  const tenpai = me.hand.length === 3 * need + 1 && playerDistance(game, ME) === 1;
  const waitLabels = tenpai && showGroups ? waits(me.hand, tiles, need, families.length).map((f) => families[f].label) : [];
  const sel = selected !== null && me.hand.includes(selected) ? tiles[selected] : null;

  const reachTiles = myAct ? riichiDiscards(game, ME) : [];
  const inRiichi = me.riichi != null;
  // リーチ中は、和了れない牌を自動でツモ切りする
  const autoDiscard = myAct && inRiichi && !canTsumo(game, ME) ? game.drawn : null;
  useEffect(() => {
    if (autoDiscard === null) return;
    const id = setTimeout(() => applyRef.current({ type: 'discard', player: ME, tile: autoDiscard }), 900);
    return () => clearTimeout(id);
  }, [autoDiscard]);
  // 和了の形なのに役が無い（1 役しばり）ときは、その旨を出す
  const tsumoView = myAct && game.drawn !== null ? winPreview(game, ME, game.drawn, 'tsumo') : null;
  const ronView = myClaim?.type === 'ron' ? winPreview(game, ME, game.lastDiscard!.tile, 'ron') : null;
  const noYaku = tsumoView !== null && !tsumoView.ok && tsumoView.yaku.length > 0;
  const winView = tsumoView?.ok ? tsumoView : ronView?.ok ? ronView : null;
  // 設定で、和了れるときは自動で和了る
  const autoWin = prefs.autoWin && winView !== null ? (tsumoView?.ok ? 'tsumo' : 'ron') : null;
  useEffect(() => {
    if (!autoWin) return;
    const id = setTimeout(() => applyRef.current(autoWin === 'tsumo' ? { type: 'tsumo', player: ME } : { type: 'claim', player: ME }), 500);
    return () => clearTimeout(id);
  }, [autoWin, game]);
  // 聴牌した瞬間に知らせる
  const wasTenpai = useRef(false);
  useEffect(() => {
    if (tenpai && !wasTenpai.current && game.phase !== 'roundEnd') {
      setBanner({ kind: 'tenpai', text: '聴牌', sub: waitLabels.join('・') || undefined, key: Date.now() });
      fx('tenpai', fxAt(rootRef.current?.querySelector('.mine .desk')));
    }
    wasTenpai.current = tenpai;
  }, [tenpai]);
  const tapTile = (t: number) => {
    if (reaching) {
      if (reachTiles.includes(t)) apply({ type: 'discard', player: ME, tile: t, riichi: true });
      return;
    }
    if (inRiichi) return setSelected(t);
    if (myAct && (selected === t || prefs.tapDiscard === 'single')) apply({ type: 'discard', player: ME, tile: t });
    else {
      setSelected(t);
      fx('select', { ...tapAt(null), power: 0.2 });
    }
  };

  // アシスト: 和了に一番近づく捨て牌に印を付ける
  const hintTiles = prefs.assist !== 'off' && myAct && !inRiichi && !reaching && !canTsumo(game, ME) ? bestDiscards(game, ME) : [];
  const view = (t: number, opts: { small?: boolean; mini?: boolean; reach?: boolean; hinted?: boolean; meaning?: boolean; onClick?: () => void; marked?: boolean } = {}) => (
    <TileView key={t} tile={tiles[t]} families={families} showGroup={showGroups} selected={selected === t} dora={tiles[t].fam === game.dora} {...opts} />
  );

  // 勝った人の一枚絵を見せてから、結果を出す
  const winKey = game.phase === 'roundEnd' && game.result!.winner !== undefined ? `${game.round}:${game.result!.winner}:${game.result!.winTile}` : null;
  const [cutinDone, setCutinDone] = useState<string | null>(null);
  useEffect(() => {
    if (!winKey) return;
    const id = setTimeout(() => setCutinDone(winKey), CUTIN_MS);
    return () => clearTimeout(id);
  }, [winKey]);
  const cutin = winKey !== null && cutinDone !== winKey && !feedback ? game.result! : null;
  // 続けて、和了った手牌を卓の上に倒して見せる
  const [shownDown, setShownDown] = useState<string | null>(null);
  const showdown = winKey !== null && !cutin && !feedback && shownDown !== winKey ? game.result! : null;
  const result = game.phase === 'roundEnd' && !feedback && !cutin && !showdown ? game.result! : null;
  useEffect(() => {
    if (!showdown || !prefs.autoNext) return;
    const id = setTimeout(() => setShownDown(winKey), 3500);
    return () => clearTimeout(id);
  }, [showdown, prefs.autoNext]);
  // 局と対局の終わりに、ごほうびを 1 回だけ渡す
  const roundKey = game.phase === 'roundEnd' ? `${game.round}:${game.result!.type}:${game.result!.winner}:${game.result!.winTile}` : null;
  useEffect(() => {
    if (!roundKey || spectate) return;
    const r = game.result!;
    const won = r.winner === ME;
    const tier = (r as { tier?: number }).tier ?? 0;
    reward({ t: 'round', won, total: won ? r.total : 0, yaku: won ? r.yaku.map((y) => y.name) : [], tier: won ? tier : 0 });
    if (r.winner !== undefined && !won && r.deltas[ME] < 0) fx('lose');
  }, [roundKey]);
  const ended = game.phase === 'gameEnd';
  useEffect(() => {
    if (!ended || spectate) return;
    // 協力戦は順位が無い。成功を 1 位、失敗を最下位として記録する
    const rank = game.team ? (game.team.score >= game.team.target ? 1 : game.players.length) : game.players.filter((p) => p.score > me.score).length + 1;
    reward({ t: 'game', rank, players: game.players.length, online: !!idleMs });
    if (rank === 1) fx('bigwin');
  }, [ended]);
  const ranking = game.phase === 'gameEnd' ? game.players.map((p, i) => ({ i, score: p.score })).sort((a, b) => b.score - a.score) : null;

  const at = (k: number) => (ME + k) % game.players.length;
  /** その辺に座る他家（手番の順） */
  const others = (side: string) => sides.flatMap((sd, k) => (k > 0 && sd === side ? [at(k)] : []));
  const melds = (i: number, mini: boolean) =>
    game.players[i].melds.length > 0 && (
      <div className="melds">
        {game.players[i].melds.map((m, k) => (
          <span key={k} className="meld">
            {m.map((t) => view(t, { small: true, mini, onClick: () => setPeek(t) }))}
          </span>
        ))}
      </div>
    );
  const nameplate = (i: number) => (
    <div className="plate">
      <b>{names[i]}</b>
      <span className="score">
        {game.dealer === i && <i className="dealer">親</i>}
        {game.players[i].score.toLocaleString()}
      </span>
      {game.players[i].riichi != null && <i className="stick" title="リーチ" />}
    </div>
  );
  const bubble = (i: number) =>
    callout?.p === i && (
      <span key={callout.key} className={`callout ${callout.bad ? 'bad' : ''}`}>
        {callout.text}
      </span>
    );
  const seat = (i: number, pos: string) => (
    <div key={i} data-p={i} className={`seat ${pos} ${pending === i ? 'active' : ''}`} style={{ '--pc': SEAT_COLORS[i] } as CSSProperties}>
      <div className="portrait">
        <Avatar src={avatars?.[i]} name={names[i]} cpu={cfg.players[i].isCpu} />
        {bubble(i)}
      </div>
      {nameplate(i)}
      {big ? (
        <span className="cnt">手牌 {game.players[i].hand.length}</span>
      ) : (
        <div className="backs">
          {game.players[i].hand.map((t) => (
            <i key={t} />
          ))}
        </div>
      )}
      {melds(i, big || pos !== 'top' || compact)}
    </div>
  );
  // 河: 新しい牌は文字つきで、古い牌は刻印だけの小さな牌に畳む。どの牌も押せば全文が見える。
  const river = (i: number, pos: string) => {
    const side = pos === 'left' || pos === 'right';
    // 大卓の他家の河は、新しい 2 枚だけ文字つきで見せる
    const full = big && i !== ME ? 2 : side ? (compact ? 3 : 6) : compact ? 4 : 6;
    const all = game.players[i].discards;
    const old = all.slice(0, Math.max(0, all.length - full));
    const opts = (t: number) => ({ small: true, reach: game.players[i].riichiTile === t, onClick: () => setPeek(t) });
    return (
      <div key={i} data-p={i} className={`river ${pos}`} style={{ '--pc': SEAT_COLORS[i] } as CSSProperties}>
        {old.length > 0 && (
          <div className="minis">
            {/* 大卓の他家は、古い牌を新しい 6 枚だけ見せる（残りは枚数） */}
            {big && i !== ME && old.length > 6 && <span className="more">+{old.length - 6}</span>}
            {(big && i !== ME ? old.slice(-6) : old).map((t) => view(t, { ...opts(t), mini: true }))}
          </div>
        )}
        <div className="fulls">{all.slice(old.length).map((t) => view(t, { ...opts(t), marked: game.lastDiscard?.tile === t && game.phase === 'claim' }))}</div>
      </div>
    );
  };
  const review = missed.length > 0 && (
    <>
      <h3>この対局で間違えた牌</h3>
      <ul className="review">
        {missed.map((d) => (
          <li key={d.face}>
            <b>{d.face}</b>
            <span>{d.answer}</span>
          </li>
        ))}
      </ul>
    </>
  );

  return (
    <div ref={rootRef} className={`table deck-${deck.id}${spectate ? ' spectating' : ''}${big ? ` big n${nPlayers}` : ''}`}>
      {spectate && <div className="watchTag">観戦中</div>}
      <Backdrop />
      <button className="quit" onClick={onExit}>
        ← やめる
      </button>
      {big ? (
        (['top', 'left', 'right'] as const).map((side) => (
          <div key={side} className={`seats ${side}`}>
            {others(side).map((i) => seat(i, side))}
          </div>
        ))
      ) : (
        <>
          {seat(at(2), 'top')}
          {seat(at(3), 'left')}
          {seat(at(1), 'right')}
        </>
      )}

      <div className="felt">
        {showdown && <Showdown result={showdown} game={game} tiles={tiles} families={families} name={names[showdown.winner!]} from={showdown.from !== undefined ? names[showdown.from] : null} onDone={() => setShownDown(winKey)} />}
        {big ? (
          (['top', 'left', 'right'] as const).map((side) => (
            <div key={side} className={`rivers ${side}`}>
              {others(side).map((i) => river(i, side))}
            </div>
          ))
        ) : (
          <>
            {river(at(2), 'top')}
            {river(at(3), 'left')}
          </>
        )}
        <div className="console">
          {pending !== null && <i className={`turn ${posOf(pending)}`} />}
          <div className="dial">
            <b>{game.wall.length}</b>
            <small>残り</small>
          </div>
          <div className="label">
            <span className="round">
              第 {game.round + 1} 局<small> / {cfg.rounds}</small>
            </span>
            <span className="sub">
              {title && `${title}・`}
              {deck.name}
            </span>
            {game.dora !== undefined && (
              <span className="doraLine">
                ドラ <Emblem fam={game.dora} /> {showGroups && families[game.dora]?.label}
              </span>
            )}
            {game.team && (
              <span className="teamLine">
                協力 {game.team.score.toLocaleString()} / {game.team.target.toLocaleString()}
                <span className="lives">
                  {Array.from({ length: cfg.coopLives ?? 5 }, (_, k) => (
                    <i key={k} className={k < game.team!.lives ? 'on' : ''} />
                  ))}
                </span>
              </span>
            )}
            {game.pot > 0 && (
              <span className="pot">
                <i className="stick" />
                供託 {game.pot}
              </span>
            )}
          </div>
          <span className="notice">{notice}</span>
        </div>
        {!big && river(at(1), 'right')}
        {river(ME, 'bottom')}
      </div>

      <div className={`mine ${pending === ME ? 'active' : ''}`}>
        <div data-p={ME} className="seat me" style={{ '--pc': SEAT_COLORS[ME] } as CSSProperties}>
          <div className="portrait">
            <Avatar src={avatars?.[ME]} name={names[ME]} />
            {bubble(ME)}
          </div>
          {nameplate(ME)}
        </div>
        <div className="desk">
          {idleMs && pending === ME && !feedback && <i key={`${game.round}.${game.wall.length}.${game.phase}.${game.claims.length}.${me.hand.length}`} className="timer" style={{ animationDuration: `${idleMs}ms` }} />}
          <div className="bar">
            <div className="info">
              {tenpai && <span className="tenpai">聴牌{waitLabels.length > 0 && `　待ち ${waitLabels.join('・')}`}</span>}
              {inRiichi && <span className="tenpai">リーチ中</span>}
              {reaching ? (
                <span className="hint">光っている牌を捨てるとリーチ。以後は手を変えられない。和了で +1000{game.team ? '' : '、1000 点を場に出す'}</span>
              ) : peek !== null ? (
                <span className="hint">{tiles[peek].def.face}</span>
              ) : sel ? (
                <>
                  <b>{sel.def.face}</b>
                  <span>{sel.def.answer}</span>
                  {showGroups && <span className="chip">{families[sel.fam].label}</span>}
                  {myAct && !inRiichi && <span className="dim">もう一度押すと捨てる</span>}
                </>
              ) : winView && prefs.assist === 'full' ? (
                <span className="hint">
                  和了れる: {winView.yaku.map((y) => y.name).join('・')}　計 {winView.total.toLocaleString()} 点
                </span>
              ) : noYaku ? (
                <span className="hint">和了の形だが役が無い（1 役しばり）。リーチするか、役が付く形に変える</span>
              ) : autoDiscard !== null ? (
                <span className="hint">和了牌ではないのでツモ切り</span>
              ) : myAct ? (
                <span className="hint">{reachTiles.length > 0 ? '聴牌にできる。リーチを押すと宣言できる' : '捨てる牌を選ぶ'}</span>
              ) : myClaim ? (
                <span className="hint">
                  {names[game.lastDiscard!.player]} の捨て牌「{tiles[game.lastDiscard!.tile].def.face}」
                </span>
              ) : null}
            </div>
            <div className="actions">
              {myAct && canTsumo(game, ME) && (
                <button className="go" onClick={() => apply({ type: 'tsumo', player: ME })}>
                  ツモ
                </button>
              )}
              {reachTiles.length > 0 && !canTsumo(game, ME) && (
                <button className={reaching ? 'pass' : 'go reachBtn'} onClick={() => { setSelected(null); setReaching(!reaching); }}>
                  {reaching ? 'やめる' : 'リーチ'}
                </button>
              )}
              {myClaim && (
                <>
                  <button className="go" onClick={() => apply({ type: 'claim', player: ME })}>
                    {myClaim.type === 'ron' ? 'ロン' : 'ポン'}
                  </button>
                  <button className="pass" onClick={() => apply({ type: 'pass', player: ME })}>
                    パス
                  </button>
                </>
              )}
            </div>
          </div>
          <div className="hand">
            {me.melds.map((m, k) => (
              <span key={k} className="meld">
                {m.map((t) => view(t, { small: true }))}
              </span>
            ))}
            {hand.map((t) => view(t, { onClick: () => tapTile(t), marked: reaching && reachTiles.includes(t), hinted: hintTiles.includes(t), meaning: prefs.showMeaning }))}
            {drawn !== null && <span className="drawn">{view(drawn, { onClick: () => tapTile(drawn), marked: reaching && reachTiles.includes(drawn), hinted: hintTiles.includes(drawn), meaning: prefs.showMeaning })}</span>}
          </div>
        </div>
      </div>

      <button className="quit bookBtn" onClick={() => setBook(true)}>
        教科書
      </button>
      {book && (
        <div className="bookLayer">
          <Textbook deckKey={deckKey} melds={cfg.melds} onExit={() => setBook(false)} />
        </div>
      )}

      <button className={`quit dojoBtn ${waiting ? 'wait' : ''} ${dojoOpen ? 'on' : ''}`} onClick={() => setDojoOpen((v) => !v)} title="相手の番の間に単語道場">
        道場
      </button>
      <DojoDrawer open={dojoOpen} status={dojoStatus} mine={myTurnNow} onClose={() => setDojoOpen(false)} />
      <button className="quit gearBtn" onClick={() => setGear(true)}>
        設定
      </button>
      {gear && <PrefsPanel onClose={() => setGear(false)} />}
      <div className="comboSlot">
        <Combo n={combo} />
      </div>
      {banner && <Banner key={banner.key} kind={banner.kind} text={banner.text} sub={banner.sub} />}

      <div className="rotate">
        画面を横向きにしてください
      </div>

      {cutin && (
        <Cutin
          key={winKey}
          result={cutin}
          name={names[cutin.winner!]}
          art={arts?.[cutin.winner!]}
          avatar={avatars?.[cutin.winner!]}
          cpu={cfg.players[cutin.winner!].isCpu}
          onDone={() => setCutinDone(winKey)}
        />
      )}

      {quiz && (
        <div className="overlay">
          <div className="modal quiz">
            {prefs.quizSeconds > 0 && <i key={`${game.round}.${quiz.tile}.${quiz.purpose}`} className="timer quizTimer" style={{ animationDuration: `${prefs.quizSeconds}s` }} />}
            <div className="ask">
              <span className={`tag ${quiz.purpose}`}>{PURPOSE[quiz.purpose]}</span>
              <span>{quiz.prompt}</span>
            </div>
            <div className="prompt">
              <span className="bigtile">{tiles[quiz.tile].def.face}</span>
            </div>
            <div className="choices">
              {quiz.choices.map((c, i) => (
                <button key={i} onClick={() => answer(i)}>
                  <i>{'ABCD'[i]}</i>
                  <span>{c}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {feedback && (
        <div className="overlay" onClick={() => setFeedback(null)}>
          <div className={`modal fb ${feedback.ok ? 'ok' : 'ng'}`}>
            <div className="mark">{feedback.ok ? '◯' : '✕'}</div>
            <div className="body">
              <p className="verdict">{feedback.ok ? '正解' : '不正解'}</p>
              <p className="word">{feedback.def.face}</p>
              <p className="ans">{feedback.def.answer}</p>
              <p className="dim">組: {feedback.label}</p>
              {!feedback.ok && (
                <>
                  <p className="dim">選んだ答え: {feedback.chosen}</p>
                  <p className="dim">{feedback.purpose === 'draw' ? 'ツモ切りになった' : '鳴き・和了は不成立'}</p>
                  <button className="go">OK</button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {result && (
        <div className="overlay">
          <div className="modal result">
            <h2>
              {result.type === 'draw' ? (
                result.coop && result.coop.lives === 0 ? '誤答が重なって流局' : '流局'
              ) : (
                <>
                  <Avatar src={avatars?.[result.winner!]} name={names[result.winner!]} cpu={cfg.players[result.winner!].isCpu} />
                  {names[result.winner!]} の{result.type === 'tsumo' ? 'ツモ' : 'ロン'}
                  {result.type === 'ron' && <small>{names[result.from!]} から</small>}
                </>
              )}
            </h2>
            <div className="cols">
              {result.yaku.length > 0 && <YakuReveal key={roundKey} result={result} />}
              {result.coop && (
                <div className={`coopBox ${result.coop.cleared ? 'cleared' : ''}`}>
                  <b>
                    {result.coop.score.toLocaleString()} / {result.coop.target.toLocaleString()}
                  </b>
                  <span>{result.coop.cleared ? '目標に届いた' : `あと ${(result.coop.target - result.coop.score).toLocaleString()} 点`}</span>
                </div>
              )}
              <ul className={`scores ${result.coop ? 'hidden' : ''}`}>
                {game.players.map((p, i) => (
                  <li key={i}>
                    <Avatar src={avatars?.[i]} name={names[i]} cpu={cfg.players[i].isCpu} />
                    <span>{names[i]}</span>
                    <b>{p.score.toLocaleString()}</b>
                    <em className={result.deltas[i] > 0 ? 'plus' : result.deltas[i] < 0 ? 'minus' : ''}>
                      {result.deltas[i] > 0 ? '+' : ''}
                      {result.deltas[i] || ''}
                    </em>
                  </li>
                ))}
              </ul>
            </div>
            {review}
            <h3>全員の手牌</h3>
            {game.players.map((p, i) => (
              <Review key={i} name={names[i]} ids={[...p.melds.flat(), ...p.hand]} tiles={tiles} families={families} />
            ))}
            {canAdvance ? (
              <button className="go" onClick={() => apply({ type: 'next' })}>
                {game.round + 1 >= cfg.rounds ? '結果を見る' : '次の局へ'}
              </button>
            ) : (
              <p className="dim">ホストが次へ進めるのを待っています</p>
            )}
          </div>
        </div>
      )}

      {missDrill && (
        <div className="bookLayer">
          <Drill deckKey={deckKey} faces={todayMisses(deck.id)} title="今日まちがえた牌の特訓" onExit={() => setMissDrill(false)} />
        </div>
      )}

      {ranking && !missDrill && (
        <div className="overlay">
          <div className="modal result">
            <h2>{game.team ? (game.team.score >= game.team.target ? '協力戦 成功' : '協力戦 失敗') : '終局'}</h2>
            {game.team && (
              <div className={`coopBox ${game.team.score >= game.team.target ? 'cleared' : ''}`}>
                <b>
                  {game.team.score.toLocaleString()} / {game.team.target.toLocaleString()}
                </b>
                <span>{game.team.score >= game.team.target ? '全員で目標に届いた' : '誤答を減らせば届く。まちがえた牌を特訓する'}</span>
              </div>
            )}
            <ul className={`scores rank ${game.team ? 'hidden' : ''}`}>
              {ranking.map((r, k) => (
                <li key={r.i} className={k === 0 ? 'first' : ''}>
                  <i>{k + 1}</i>
                  <Avatar src={avatars?.[r.i]} name={names[r.i]} cpu={cfg.players[r.i].isCpu} />
                  <span>{names[r.i]}</span>
                  <b>{r.score.toLocaleString()}</b>
                </li>
              ))}
            </ul>
            {review}
            {!spectate && todayMisses(deck.id).length > 0 && (
              <div className="afterGame">
                <button className="go alt" onClick={() => setMissDrill(true)}>
                  今日まちがえた {todayMisses(deck.id).length} 枚を特訓（約 3 分）
                </button>
                {deck.typed && (
                  <a className="dojoLink" href={DOJO_URL} target="_blank" rel="noreferrer">
                    単語道場で復習する
                  </a>
                )}
              </div>
            )}
            {canAdvance ? (
              <button className="go" onClick={onRestart}>
                もう一度
              </button>
            ) : (
              <p className="dim">ホストが再戦を始めると、次の対局に入ります</p>
            )}
            <button className="pass" onClick={onExit}>
              ホームへ
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** 和了った手牌を、面子・雀頭ごとに卓の上へ倒して見せる */
function Showdown({ result, game, tiles, families, name, from, onDone }: { result: RoundResult; game: GameState; tiles: Tile[]; families: Families; name: string; from: string | null; onDone: () => void }) {
  const p = game.players[result.winner!];
  const win = result.winTile!;
  const hand = p.hand.includes(win) ? p.hand : [...p.hand, win];
  const byFam = new Map<number, number[]>();
  for (const t of hand) byFam.set(tiles[t].fam, [...(byFam.get(tiles[t].fam) ?? []), t]);
  const blocks: { ids: number[]; fam: number; pon?: boolean }[] = [];
  for (const [fam, ids] of byFam) {
    // 同じ組が 5 枚以上あるときは、面子 + 雀頭に分ける
    const rest = [...ids];
    while (rest.length > 3) blocks.push({ ids: rest.splice(0, 3), fam });
    blocks.push({ ids: rest, fam });
  }
  blocks.sort((a, b) => b.ids.length - a.ids.length);
  blocks.push(...p.melds.map((ids) => ({ ids, fam: tiles[ids[0]].fam, pon: true })));
  let n = 0;
  return (
    <div className="showdown" onClick={onDone}>
      <div className="head">
        <span>
          <b>{name}</b> の{result.type === 'tsumo' ? 'ツモ' : 'ロン'}
          {from && <small>{from} から</small>}
        </span>
        <button className="go" onClick={onDone}>
          点数へ
        </button>
      </div>
      <div className="blocks">
        {blocks.map((b, k) => (
          <div key={k} className={`blk ${b.ids.length === 2 ? 'pair' : ''}`}>
            <div className="row">
              {b.ids.map((t) => (
                <span key={t} className={`slot ${t === win ? 'win' : ''}`} style={{ animationDelay: `${n++ * 0.06}s` }}>
                  <TileView tile={tiles[t]} families={families} showGroup />
                  <small>{tiles[t].def.answer}</small>
                </span>
              ))}
            </div>
            <span className="cap">
              {b.pon ? 'ポン・' : ''}
              {b.ids.length === 2 ? '雀頭・' : ''}
              {families[b.fam].label}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** 局の終わりに、手牌を組ごとに答えつきで見せる */
function Review({ name, ids, tiles, families }: { name: string; ids: number[]; tiles: Tile[]; families: Families }) {
  const byFam = new Map<number, Tile[]>();
  for (const id of ids) byFam.set(tiles[id].fam, [...(byFam.get(tiles[id].fam) ?? []), tiles[id]]);
  return (
    <div className="reviewHand">
      <b>{name}</b>
      {[...byFam.entries()]
        .sort((a, b) => b[1].length - a[1].length)
        .map(([fam, ts]) => (
          <div key={fam}>
            <span className="tag">{families[fam].label}</span>
            {[...new Map(ts.map((t) => [t.def.face, t.def])).values()].map((d) => (
              <span key={d.face} className="pair">
                <b>{d.face}</b> {d.answer}
              </span>
            ))}
          </div>
        ))}
    </div>
  );
}
