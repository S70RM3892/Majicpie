import { useEffect, useRef, useState } from 'react';
import { cpuAction, timeoutAction } from '../engine/ai';
import { canTsumo, pendingPlayer, playerDistance } from '../engine/game';
import { waits } from '../engine/hand';
import type { Action, Deck, GameEvent, GameState, Tile, TileDef } from '../engine/types';
import { record } from '../stats';
import { Avatar } from './Avatar';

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
  /** 席ごとのアイコン画像（無ければ頭文字） */
  avatars?: (string | null)[];
  onExit: () => void;
  onRestart: () => void;
}

interface Feedback {
  def: TileDef;
  ok: boolean;
  chosen: string;
  label: string;
  purpose: string;
}

function TileView({
  tile,
  families,
  showGroup,
  small,
  selected,
  marked,
  onClick,
}: {
  tile: Tile;
  families: GameState['ctx']['families'];
  showGroup: boolean;
  small?: boolean;
  selected?: boolean;
  marked?: boolean;
  onClick?: () => void;
}) {
  const hue = Math.round((tile.fam * 360) / families.length);
  const len = tile.def.face.length;
  const cls = ['tile', small && 'small', selected && 'selected', marked && 'marked', len > 12 ? 'xlong' : len > 7 ? 'long' : ''].filter(Boolean).join(' ');
  return (
    <button className={cls} style={showGroup ? { borderBottomColor: `hsl(${hue} 70% 45%)` } : undefined} onClick={onClick} disabled={!onClick}>
      <span className="face">{tile.def.face}</span>
      {showGroup && !small && <span className="group">{families[tile.fam].label}</span>}
    </button>
  );
}

function describe(e: GameEvent, names: string[]): string | null {
  switch (e.t) {
    case 'miss':
      return `${names[e.p]}: 誤答${e.purpose === 'draw' ? 'でツモ切り' : e.purpose === 'pon' ? '、ポン失敗' : '、ロン失敗'}`;
    case 'pon':
      return `${names[e.p]}: ポン`;
    case 'win':
      return `${names[e.p]}: ${e.type === 'tsumo' ? 'ツモ' : 'ロン'}`;
    case 'exhausted':
      return '流局';
    default:
      return null;
  }
}

export function Game({ deck, game, apply: applyAction, me: ME, showGroups, drive, idleMs, canAdvance, title, avatars, onExit, onRestart }: Props) {
  const cfg = game.cfg;
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [notice, setNotice] = useState('');
  const [missed, setMissed] = useState<TileDef[]>([]);

  const names = cfg.players.map((p) => p.name);
  const { tiles, families } = game.ctx;
  const me = game.players[ME];
  const pending = pendingPlayer(game);
  const apply = (a: Action) => {
    setSelected(null);
    applyAction(a);
  };
  const prevPhase = useRef(game.phase);
  const applyRef = useRef(apply);
  applyRef.current = apply;

  useEffect(() => {
    const text = game.events.map((e) => describe(e, names)).filter(Boolean);
    if (text.length > 0) setNotice(text[text.length - 1]!);
    // 再戦が始まったら、間違えた牌の一覧を空にする
    if (prevPhase.current === 'gameEnd' && game.phase !== 'gameEnd') setMissed([]);
    prevPhase.current = game.phase;
  }, [game]);

  // CPU の手番を進める。自分の解答の結果を見せている間は止める。
  useEffect(() => {
    if (!drive || feedback || pending === null || !cfg.players[pending].isCpu) return;
    const id = setTimeout(() => applyRef.current(cpuAction(game)), game.phase === 'quiz' ? 250 : 550);
    return () => clearTimeout(id);
  }, [game, feedback, drive]);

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

  // 正解の表示は自動で閉じる
  useEffect(() => {
    if (!feedback?.ok) return;
    const id = setTimeout(() => setFeedback(null), 700);
    return () => clearTimeout(id);
  }, [feedback]);

  const quiz = game.phase === 'quiz' && game.quiz!.player === ME && !feedback ? game.quiz! : null;
  const answer = (choice: number) => {
    const q = game.quiz!;
    const tile = tiles[q.tile];
    const ok = choice === q.correct;
    record(deck.id, tile.def.face, ok);
    if (!ok) setMissed((m) => (m.includes(tile.def) ? m : [...m, tile.def]));
    setFeedback({ def: tile.def, ok, chosen: q.choices[choice], label: families[tile.fam].label, purpose: q.purpose });
    apply({ type: 'answer', player: ME, choice });
  };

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

  const tapTile = (t: number) => {
    if (myAct && selected === t) apply({ type: 'discard', player: ME, tile: t });
    else setSelected(t);
  };

  const view = (t: number, opts: { small?: boolean; onClick?: () => void; marked?: boolean } = {}) => (
    <TileView key={t} tile={tiles[t]} families={families} showGroup={showGroups} selected={selected === t} {...opts} />
  );

  const resultReady = game.phase === 'roundEnd' && !feedback ? game.result! : null;
  const ranking = game.phase === 'gameEnd' ? game.players.map((p, i) => ({ name: names[i], score: p.score })).sort((a, b) => b.score - a.score) : null;

  // 勝った人のアイコンを大きく見せてから、結果を出す
  const winKey = game.phase === 'roundEnd' && game.result!.winner !== undefined ? `${game.round}:${game.result!.winner}:${game.result!.winTile}` : null;
  const [cutinDone, setCutinDone] = useState<string | null>(null);
  useEffect(() => {
    if (!winKey) return;
    const id = setTimeout(() => setCutinDone(winKey), 2300);
    return () => clearTimeout(id);
  }, [winKey]);
  const cutin = winKey !== null && cutinDone !== winKey && !feedback ? game.result! : null;
  const result = cutin ? null : resultReady;

  const seat = (i: number, pos: string) => {
    const p = game.players[i];
    return (
      <div className={`seat ${pos} ${pending === i ? 'active' : ''}`}>
        <Avatar src={avatars?.[i]} name={names[i]} cpu={cfg.players[i].isCpu} />
        <div className="meta">
          <b>{names[i]}</b>
          <span>
            {game.dealer === i && <i className="dealer">親</i>}
            {p.score}
          </span>
        </div>
        <div className="backs">
          {p.hand.map((t) => (
            <i key={t} />
          ))}
        </div>
        {pos === 'top' && melds(i)}
      </div>
    );
  };
  // 相手の副露。上の人は席の横、左右の人は机の上（捨て牌の手前）に置く。
  const melds = (i: number) =>
    game.players[i].melds.length > 0 && (
      <div className="melds">
        {game.players[i].melds.map((m, k) => (
          <span key={k} className="meld">
            {m.map((t) => view(t, { small: true }))}
          </span>
        ))}
      </div>
    );
  const river = (i: number, pos: string, max: number) => (
    <div className={`river ${pos}`}>
      {(pos === 'left' || pos === 'right') && melds(i)}
      {game.players[i].discards.slice(-max).map((t) => view(t, { small: true, marked: game.lastDiscard?.tile === t && game.phase === 'claim' }))}
    </div>
  );
  const at = (k: number) => (ME + k) % game.players.length;

  return (
    <div className="table">
      <button className="quit" onClick={onExit}>
        ← やめる
      </button>
      {seat(at(2), 'top')}
      {seat(at(3), 'left')}
      {seat(at(1), 'right')}

      <div className="felt">
        {river(at(2), 'top', 8)}
        {river(at(3), 'left', 6)}
        <div className="center">
          <span className="dim">
            {title && `${title}　`}
            {deck.name}　第 {game.round + 1}/{cfg.rounds} 局
          </span>
          <b>山 {game.wall.length}</b>
          <span className="notice">{notice}</span>
        </div>
        {river(at(1), 'right', 6)}
        {river(ME, 'bottom', 8)}
      </div>

      <div className={`mine ${pending === ME ? 'active' : ''}`}>
        <div className="seat me">
          <Avatar src={avatars?.[ME]} name={names[ME]} />
          <div className="meta">
            <b>{names[ME]}</b>
            <span>
              {game.dealer === ME && <i className="dealer">親</i>}
              {me.score}
            </span>
          </div>
        </div>
        <div className="desk">
          {idleMs && pending === ME && !feedback && <i key={`${game.round}.${game.wall.length}.${game.phase}.${game.claims.length}.${me.hand.length}`} className="timer" style={{ animationDuration: `${idleMs}ms` }} />}
          <div className="bar">
            <div className="info">
              {tenpai && <span className="tenpai">聴牌{waitLabels.length > 0 && `（待ち: ${waitLabels.join('・')}）`}　</span>}
              {sel ? (
                <>
                  <b>{sel.def.face}</b>　{sel.def.answer}
                  {showGroups && <span className="dim">　［{families[sel.fam].label}］</span>}
                  {myAct && <span className="dim">　もう一度押すと捨てる</span>}
                </>
              ) : myAct ? (
                '捨てる牌を選ぶ'
              ) : myClaim ? (
                `${names[game.lastDiscard!.player]} の捨て牌「${tiles[game.lastDiscard!.tile].def.face}」`
              ) : (
                '\u00a0'
              )}
            </div>
            <div className="actions">
              {myAct && canTsumo(game, ME) && (
                <button className="go" onClick={() => apply({ type: 'tsumo', player: ME })}>
                  ツモ
                </button>
              )}
              {myClaim && (
                <>
                  <button className="go" onClick={() => apply({ type: 'claim', player: ME })}>
                    {myClaim.type === 'ron' ? 'ロン' : 'ポン'}
                  </button>
                  <button onClick={() => apply({ type: 'pass', player: ME })}>パス</button>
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
            {hand.map((t) => view(t, { onClick: () => tapTile(t) }))}
            {drawn !== null && <span className="drawn">{view(drawn, { onClick: () => tapTile(drawn) })}</span>}
          </div>
        </div>
      </div>

      <div className="rotate">画面を横向きにしてください</div>

      {cutin && (
        <div className="cutin" key={winKey} onClick={() => setCutinDone(winKey)}>
          <div className="band">
            <Avatar src={avatars?.[cutin.winner!]} name={names[cutin.winner!]} cpu={cfg.players[cutin.winner!].isCpu} className="big" />
            <div className="shout">
              <b>{cutin.type === 'tsumo' ? 'ツモ！' : 'ロン！'}</b>
              <span>{names[cutin.winner!]}</span>
            </div>
          </div>
        </div>
      )}

      {quiz && (
        <div className="overlay">
          <div className="modal quiz">
            <p className="dim">{quiz.purpose === 'draw' ? 'ツモ' : quiz.purpose === 'pon' ? 'ポン' : 'ロン'}　{quiz.prompt}</p>
            <p className="prompt">{tiles[quiz.tile].def.face}</p>
            {quiz.choices.map((c, i) => (
              <button key={i} onClick={() => answer(i)}>
                {c}
              </button>
            ))}
          </div>
        </div>
      )}

      {feedback && (
        <div className="overlay" onClick={() => setFeedback(null)}>
          <div className={`modal fb ${feedback.ok ? 'ok' : 'ng'}`}>
            <p className="verdict">{feedback.ok ? '正解' : '不正解'}</p>
            <p className="prompt">{feedback.def.face}</p>
            <p>{feedback.def.answer}</p>
            <p className="dim">組: {feedback.label}</p>
            {!feedback.ok && (
              <>
                <p className="dim">選んだ答え: {feedback.chosen}</p>
                <p className="dim">{feedback.purpose === 'draw' ? 'ツモ切りになった' : '鳴き・和了は不成立'}</p>
                <button>OK</button>
              </>
            )}
          </div>
        </div>
      )}

      {result && (
        <div className="overlay">
          <div className="modal result">
            <h2>{result.type === 'draw' ? '流局' : `${names[result.winner!]} の${result.type === 'tsumo' ? 'ツモ' : `ロン（${names[result.from!]} から）`}`}</h2>
            {result.yaku.length > 0 && (
              <table>
                <tbody>
                  {result.yaku.map((y) => (
                    <tr key={y.name}>
                      <td>{y.name}</td>
                      <td>{y.pts}</td>
                    </tr>
                  ))}
                  <tr className="total">
                    <td>計</td>
                    <td>{result.total}</td>
                  </tr>
                </tbody>
              </table>
            )}
            <table>
              <tbody>
                {game.players.map((p, i) => (
                  <tr key={i}>
                    <td>{names[i]}</td>
                    <td>{p.score}</td>
                    <td className={result.deltas[i] > 0 ? 'plus' : result.deltas[i] < 0 ? 'minus' : 'dim'}>
                      {result.deltas[i] > 0 ? '+' : ''}
                      {result.deltas[i] || ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {missed.length > 0 && (
              <>
                <h3>この対局で間違えた牌</h3>
                <ul className="review">
                  {missed.map((d) => (
                    <li key={d.face}>
                      <b>{d.face}</b>　{d.answer}
                    </li>
                  ))}
                </ul>
              </>
            )}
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

      {ranking && (
        <div className="overlay">
          <div className="modal result">
            <h2>終局</h2>
            <table>
              <tbody>
                {ranking.map((r, i) => (
                  <tr key={r.name} className={i === 0 ? 'total' : ''}>
                    <td>{i + 1} 位</td>
                    <td>{r.name}</td>
                    <td>{r.score}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {missed.length > 0 && (
              <>
                <h3>この対局で間違えた牌</h3>
                <ul className="review">
                  {missed.map((d) => (
                    <li key={d.face}>
                      <b>{d.face}</b>　{d.answer}
                    </li>
                  ))}
                </ul>
              </>
            )}
            {canAdvance ? (
              <button className="go" onClick={onRestart}>
                もう一度
              </button>
            ) : (
              <p className="dim">ホストが再戦を始めると、次の対局に入ります</p>
            )}
            <button onClick={onExit}>ホームへ</button>
          </div>
        </div>
      )}
    </div>
  );
}

/** 局の終わりに、手牌を組ごとに答えつきで見せる */
function Review({ name, ids, tiles, families }: { name: string; ids: number[]; tiles: Tile[]; families: GameState['ctx']['families'] }) {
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
