import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { decks } from '../data/decks';
import { createGame, step } from '../engine/game';
import type { Action, GameConfig } from '../engine/types';
import { nameProblem, passphraseProblem } from '../online/account';
import { fetchArts, fetchProfiles, signIn, signOut, signUp, type Account } from '../online/client';
import { CHAT_GAP_MS, CHAT_SHOW_MS, openLive, PHRASES, STAMPS, type ChatBody, type ChatMessage, type Live, type Presence } from '../online/chat';
import { syncSave, type SaveFns } from '../online/cloud';
import { allWantAgain, cpuStyleOf, createRoom, fetchMembers, fetchRoom, joinRoom, leaveRoom, pushRoom, seatsFor, spectateRoom, watchRoom, watchSpectate, type Member, type Room, type RoomConfig, type Seat } from '../online/rooms';
import { pack, unpack } from '../online/serialize';
import { flushWeekly } from '../online/weekly';
import { loadProfile, type Profile } from '../profile';
import { Backdrop } from './Backdrop';
import { Game } from './Game';
import { configSummary, Lobby } from './Lobby';
import { SEAT_COLORS, sidesFor } from './seating';
import './online.css';

/** 前に入った部屋（落ちたとき・閉じたときに戻れるように） */
const LAST_ROOM = 'majicpie.lastRoom';

function message(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

function newGame(config: RoomConfig, seats: Seat[]) {
  const cfg: GameConfig = {
    melds: config.melds,
    rounds: config.rounds,
    shibari: config.shibari ?? true,
    mode: config.mode ?? 'versus',
    startScore: config.startScore,
    coopLives: config.coopLives,
    players: seats.map((s, i) => ({ name: s.name, isCpu: s.uid === null, skill: s.uid === null ? (config.mode === 'coop' ? Math.max(0.9, config.skill) : config.skill) : 1, style: s.uid === null ? cpuStyleOf(config.cpuStyle, i) : undefined })),
  };
  return pack(createGame(decks[config.deck], cfg, crypto.getRandomValues(new Int32Array(1))[0]));
}


export function Online({
  config,
  showGroups,
  account,
  onAccount,
  onExit,
  save,
  joinCode,
}: {
  config: RoomConfig;
  showGroups: boolean;
  account: Account | null | undefined;
  onAccount: (a: Account | null) => void;
  onExit: () => void;
  /** 端末間の保存に使う関数（../meta の exportMeta / importMeta、../study の exportStudy / importStudy）。渡すと「端末間の保存」を出す */
  save?: SaveFns;
  /** 招待リンクで開いたときの部屋コード。ログインしていれば、そのまま入る */
  joinCode?: string;
}) {
  const [room, setRoomRaw] = useState<Room | null>(null);
  const setRoom = (r: Room | null) => {
    if (r) {
      localStorage.setItem(LAST_ROOM, r.code);
      invite.current = undefined; // 招待で入るのは 1 回だけ（部屋を出たあと、勝手に入り直さない）
    }
    setRoomRaw(r);
  };
  const invite = useRef(joinCode);
  const [watch, setWatch] = useState<Room | null>(null);
  const [error, setError] = useState('');
  const setAccount = onAccount;
  // 表示名は、ホームで設定した名前（無ければアカウントの名前）
  const player = account && { ...account, name: loadProfile()?.name.trim() || account.name };

  // ためておいた週間リーグの増分を送る
  useEffect(() => {
    if (account) flushWeekly(account.id, player!.name).catch(() => {});
  }, [account?.id]);

  const back = (
    <button className="start alt" onClick={onExit}>
      ← 戻る
    </button>
  );
  if (account === undefined) return <main className="home online">
        <Backdrop />読み込み中…</main>;
  if (account === null)
    return (
      <main className="home online">
        <Backdrop />
        <h1 className="logo">オンライン対戦</h1>
        {joinCode && <p className="dojoNote">招待された部屋 <b>{joinCode}</b> には、ログインするとそのまま入る。</p>}
        <AuthForm onDone={setAccount} />
        {back}
      </main>
    );
  if (watch)
    return (
      <WatchView
        account={player!}
        initial={watch}
        showGroups={showGroups}
        onExit={(why) => {
          setWatch(null);
          setError(why ?? '');
        }}
      />
    );
  if (room)
    return (
      <RoomView
        account={player!}
        initial={room}
        showGroups={showGroups}
        onExit={(why) => {
          // 閉じられた部屋・自分で閉じた部屋には戻れない
          if (why || room.host === account.id) localStorage.removeItem(LAST_ROOM);
          setRoom(null);
          setError(why ?? '');
        }}
      />
    );
  return (
    <main className="home online">
        <Backdrop />
      <h1 className="logo">オンライン対戦</h1>
      <section>
        <h2>アカウント</h2>
        <p>
          <b>{account.name}</b> でログイン中（表示名: {player!.name}）
        </p>
        <button onClick={() => signOut().then(() => setAccount(null))}>ログアウト</button>
      </section>
      <EnterRoom account={player!} config={config} joinCode={invite.current} onRoom={setRoom} onWatch={setWatch} />
      {save && <CloudSave account={account} fns={save} />}
      <p className="error">{error}</p>
      {back}
    </main>
  );
}

export function AuthForm({ onDone }: { onDone: (a: Account) => void }) {
  const [name, setName] = useState('');
  const [pass, setPass] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  const enter = (fn: typeof signIn) => {
    const problem = nameProblem(name) ?? passphraseProblem(pass);
    if (problem) return setError(problem);
    setBusy(true);
    setError('');
    fn(name, pass)
      .then(onDone)
      .catch((e) => setError(message(e)))
      .finally(() => setBusy(false));
  };
  return (
    <section>
      <h2>名前と合言葉</h2>
      <p className="dojoNote">
        <b>単語道場（Kioxia）のアカウントがそのまま使える。</b>同じ名前・同じ合言葉を入れて「ログイン」。持っていなければ「新しく登録」。
      </p>
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="名前（16 文字まで）"
        name="username"
        autoComplete="username"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
      />
      <div className="passRow">
        <input
          value={pass}
          onChange={(e) => setPass(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && enter(signIn)}
          placeholder="合言葉（6 文字以上）"
          type={show ? 'text' : 'password'}
          name="password"
          autoComplete="current-password"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
        />
        <button type="button" className="passToggle" aria-pressed={show} onClick={() => setShow((v) => !v)}>
          {show ? '隠す' : '表示'}
        </button>
      </div>
      <p className="error">{error}</p>
      <div className="row">
        <button disabled={busy} onClick={() => enter(signIn)}>
          ログイン
        </button>
        <button disabled={busy} onClick={() => enter(signUp)}>
          新しく登録
        </button>
      </div>
    </section>
  );
}

function CloudSave({ account, fns }: { account: Account; fns: SaveFns }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const run = () => {
    setBusy(true);
    setNote('');
    syncSave(account.id, fns)
      .then((r) => setNote(r.pulled ? '同期した（サーバーの記録と合わせた）' : 'サーバーに初めて保存した'))
      .catch((e) => setNote(message(e)))
      .finally(() => setBusy(false));
  };
  return (
    <section>
      <h2>端末間の保存</h2>
      <p className="dim">スタンプ・スキン・暗記の段階を、同じアカウントの別の端末と合わせる。多い方・新しい方が残る。</p>
      <div className="cloudRow">
        <button disabled={busy} onClick={run}>
          {busy ? '同期中…' : '同期する'}
        </button>
        <span className="dim">{note}</span>
      </div>
    </section>
  );
}

function EnterRoom({ account, config, joinCode, onRoom, onWatch }: { account: Account; config: RoomConfig; joinCode?: string; onRoom: (r: Room) => void; onWatch: (r: Room) => void }) {
  const [code, setCode] = useState(joinCode ?? '');
  const last = useMemo(() => localStorage.getItem(LAST_ROOM), []);
  const invited = useRef(false);
  // 招待リンクで来たら、そのまま入る
  useEffect(() => {
    if (!joinCode || invited.current) return;
    invited.current = true;
    run(joinRoom(account, joinCode));
  }, [joinCode]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const run = (p: Promise<Room>) => {
    setBusy(true);
    setError('');
    p.then(onRoom)
      .catch((e) => setError(message(e)))
      .finally(() => setBusy(false));
  };
  return (
    <section>
      <h2>部屋</h2>
      <button className="start" disabled={busy} onClick={() => run(createRoom(account, config))}>
        部屋を作る
      </button>
      <p className="dim">はじめの設定: {configSummary(config)}。デッキ・局数・席順などは、部屋のロビーでいつでも変えられる。</p>
      <h2>友達の部屋に入る</h2>
      <div className="row">
        <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5))} placeholder="部屋コード（5 文字）" />
        <button disabled={busy || code.length !== 5} onClick={() => run(joinRoom(account, code))}>
          入る
        </button>
        <button
          disabled={busy || code.length !== 5}
          onClick={() => {
            setBusy(true);
            setError('');
            spectateRoom(code)
              .then((r) => (r ? onWatch(r) : setError('その部屋は見つかりません')))
              .catch((e) => setError(message(e)))
              .finally(() => setBusy(false));
          }}
        >
          観戦
        </button>
      </div>
      {last && last !== code && (
        <button className="mini" disabled={busy} onClick={() => run(joinRoom(account, last))}>
          前の部屋に戻る（{last}）
        </button>
      )}
      <p className="dim">満席や対局中の部屋は「観戦」で見られる（席は取らない）。</p>
      <p className="error">{error}</p>
    </section>
  );
}

function RoomView({ account, initial, showGroups, onExit }: { account: Account; initial: Room; showGroups: boolean; onExit: (why?: string) => void }) {
  const [room, setRoomState] = useState(initial);
  const [members, setMembers] = useState<Member[]>([]);
  const [error, setError] = useState('');
  const [profiles, setProfiles] = useState<Record<string, Profile>>({});
  const [arts, setArts] = useState<Record<string, string | null>>({});
  const roomRef = useRef(room);
  const sending = useRef(false);
  const setRoom = (r: Room) => {
    roomRef.current = r;
    setRoomState(r);
  };
  const isHost = room.host === account.id;
  const { live, presence, messages } = useLive(initial.code, account, false);
  // 席の無い参加者は観戦として数える
  const seated = room.status !== 'playing' || room.seats.some((s) => s.uid === account.id);
  useEffect(() => live?.track({ watch: !seated }), [live, seated]);

  // 他の人の変更を受け取る。手元より古い版は無視する。
  useEffect(
    () =>
      watchRoom(initial.code, (r) => {
        if (!r) return onExit('部屋が閉じられました');
        if (r.version > roomRef.current.version || (r.version === roomRef.current.version && !sending.current)) setRoom(r);
      }),
    [initial.code],
  );

  useEffect(() => {
    if (room.status !== 'lobby') return;
    const load = () =>
      fetchMembers(room.code)
        .then(setMembers)
        .catch(() => {});
    load();
    const id = setInterval(load, 2000);
    return () => clearInterval(id);
  }, [room.code, room.status]);

  // 参加者のアイコンを取りにいく（顔ぶれが変わったときだけ）
  const uids = (room.status === 'lobby' ? members.map((m) => m.user_id) : room.seats.flatMap((s) => (s.uid ? [s.uid] : []))).sort().join(',');
  useEffect(() => {
    if (!uids) return;
    fetchProfiles(uids.split(','))
      .then(setProfiles)
      .catch(() => {});
    // カットインの一枚絵は、対局が始まってから読む
    if (room.status === 'playing')
      fetchArts(uids.split(','))
        .then(setArts)
        .catch(() => {});
  }, [uids, room.status]);

  /** 手元を先に書き換えてから送る。他の人に先を越されていたら、サーバーの状態に合わせ直す。 */
  const push = (patch: Parameters<typeof pushRoom>[1]) => {
    const cur = roomRef.current;
    if (sending.current) return;
    sending.current = true;
    setRoom({ ...cur, ...patch, version: cur.version + 1 });
    pushRoom(cur, patch)
      .then((ok) => (ok ? null : fetchRoom(cur.code)))
      .catch((e) => {
        setError(message(e));
        return fetchRoom(cur.code).catch(() => cur);
      })
      .then((r) => r && setRoom(r))
      .finally(() => {
        sending.current = false;
        // 送っている間にためた設定の変更を、続けて送る
        const q = queued.current;
        queued.current = null;
        if (q) setConfig(q);
      });
  };
  const queued = useRef<Partial<RoomConfig> | null>(null);
  /** ロビーの設定を変える（ホストだけ）。送信中に押した分は、まとめて後で送る */
  const setConfig = (patch: Partial<RoomConfig>) => {
    if (sending.current) {
      queued.current = { ...queued.current, ...patch };
      return;
    }
    push({ config: { ...roomRef.current.config, ...patch } });
  };

  const deck = decks[room.config.deck];
  const game = useMemo(() => {
    try {
      return room.state ? unpack(room.state, deck) : null;
    } catch (e) {
      setError(message(e));
      return null;
    }
  }, [room.state, deck]);

  const exit = () => {
    leaveRoom(account, room).catch(() => {});
    onExit();
  };

  if (room.status === 'playing' && game) {
    const seat = room.seats.findIndex((s) => s.uid === account.id);
    // 席の無い参加者（対局中に入った人・5 人目以降）は観戦になる
    const watching = seat < 0;
    const me = watching ? 0 : seat;
    const apply = (a: Action) => {
      const cur = roomRef.current;
      if (!cur.state || watching) return;
      try {
        push({ state: pack(step(unpack(cur.state, deck), a, deck)) });
      } catch {
        // 他の人の操作で状況が変わったあとの古い操作は捨てる
      }
    };
    return (
      <>
        <Game
          deck={deck}
          game={game}
          apply={apply}
          me={me}
          showGroups={showGroups}
          drive={!watching && me === room.seats.findIndex((s) => s.uid !== null)}
          idleMs={watching ? undefined : (room.config.thinkSec ?? 40) * 1000}
          canAdvance={isHost && !watching}
          title={`部屋 ${room.code}${watching ? '（観戦）' : ''}`}
          avatars={room.seats.map((s) => (s.uid ? profiles[s.uid]?.avatar ?? null : null))}
          arts={room.seats.map((s) => (s.uid ? arts[s.uid] ?? null : null))}
          onExit={watching ? () => onExit() : exit}
          onRestart={() => push({ state: newGame(room.config, room.seats) })}
          {...(watching ? ({ spectate: true } as object) : {})}
        />
        <RoomChat live={live} messages={messages} me={me} seats={room.seats} canSend={!watching} />
        <LiveBadges watching={watching} presence={presence} />
        {!watching && game.phase === 'gameEnd' && (
          <Rematch
            room={room}
            uid={account.id}
            isHost={isHost}
            presence={presence}
            onVote={(v) => live?.track({ again: v ? room.version : null })}
            onStart={() => push({ state: newGame(room.config, room.seats) })}
            onLobby={() => push({ status: 'lobby', state: null })}
          />
        )}
      </>
    );
  }

  const start = () => {
    const seats = seatsFor(room.config, members);
    push({ seats, status: 'playing', state: newGame(room.config, seats) });
  };

  return (
    <Lobby
      room={room}
      members={members}
      profiles={profiles}
      presence={presence}
      messages={messages}
      live={live}
      uid={account.id}
      error={error}
      onConfig={setConfig}
      onStart={start}
      onExit={exit}
    />
  );
}

/** 部屋の Realtime チャンネル（一言・スタンプ・presence）を開く */
function useLive(code: string, account: Account, watch: boolean) {
  const [live, setLive] = useState<Live | null>(null);
  const [presence, setPresence] = useState<Presence[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  useEffect(() => {
    const l = openLive(
      code,
      { uid: account.id, name: account.name, watch },
      {
        // ロビーの記録のために、新しい 20 件は残す（対局中の吹き出しは RoomChat が時刻で選ぶ）
        message: (m) => setMessages((ms) => [...ms.slice(-19), m]),
        presence: setPresence,
      },
    );
    setLive(l);
    return () => {
      l.close();
      setLive(null);
    };
  }, [code, account.id, watch]);
  return { live, presence, messages };
}

function StampFace({ id }: { id: string }) {
  const st = STAMPS.find((x) => x.id === id);
  if (!st) return null;
  return (
    <span className={`stampFace s-${st.shape} c-${st.color}`} aria-label={`スタンプ ${st.text}`}>
      {st.text}
    </span>
  );
}

function bodyLabel(b: ChatBody): string {
  return b.kind === 'phrase' ? PHRASES[b.id] : (STAMPS.find((s) => s.id === b.id)?.text ?? '');
}

/**
 * 対局画面に重ねる、定型の一言と表情のスタンプ。送った人の席の近くに 2.5 秒出す。連打は 1.5 秒に 1 回まで。
 * me は見ている人の席（観戦者は 0）。席の並びは Game と同じ（自分 = 下、次 = 右、向かい = 上、前 = 左）。
 */
export function RoomChat({ live, messages, me, seats, canSend = true }: { live: Live | null; messages: ChatMessage[]; me: number; seats: Seat[]; canSend?: boolean }) {
  const [open, setOpen] = useState(false);
  const [cool, setCool] = useState(false);
  const [, setTick] = useState(0);
  const send = (b: ChatBody) => {
    if (!live || cool) return;
    if (!live.send(b)) return;
    setCool(true);
    setTimeout(() => setCool(false), CHAT_GAP_MS);
    setOpen(false);
  };
  const now = Date.now();
  // 1 人 1 つ（新しいもの）だけ出す
  const shown = new Map<string, ChatMessage>();
  for (const m of messages) if (now - m.at < CHAT_SHOW_MS) shown.set(m.uid, m);
  // 出ている吹き出しが消える時刻に描き直す
  const nextExpiry = Math.min(...[...shown.values()].map((m) => m.at + CHAT_SHOW_MS));
  useEffect(() => {
    if (!Number.isFinite(nextExpiry)) return;
    const id = setTimeout(() => setTick((t) => t + 1), Math.max(0, nextExpiry - Date.now()) + 20);
    return () => clearTimeout(id);
  }, [nextExpiry]);
  const n = seats.length || 4;
  return (
    <>
      {[...shown.values()].map((m) => {
        const seat = seats.findIndex((s) => s.uid === m.uid);
        if (seat < 0) return null;
        // 吹き出しは、その人の座る辺に出す（下 0・右 1・上 2・左 3）
        const pos = ['bottom', 'right', 'top', 'left'].indexOf(sidesFor(n)[(seat - me + n) % n]);
        return (
          <div key={`${m.uid}:${m.at}`} className={`chatBubble p${pos}`} style={{ '--pc': SEAT_COLORS[seat] } as CSSProperties} role="status">
            {m.body.kind === 'phrase' ? <span className="phrase">{PHRASES[m.body.id]}</span> : <StampFace id={m.body.id} />}
            <span className="who">{seats[seat].name}</span>
          </div>
        );
      })}
      {canSend && (
        <button className={`chatToggle ${open ? 'on' : ''}`} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          一言
        </button>
      )}
      {canSend && open && (
        <div className={`chatPad ${cool ? 'cool' : ''}`}>
          <div className="phrases">
            {PHRASES.map((p, i) => (
              <button key={p} disabled={cool} onClick={() => send({ kind: 'phrase', id: i })}>
                {p}
              </button>
            ))}
          </div>
          <div className="stamps">
            {STAMPS.map((st) => (
              <button key={st.id} disabled={cool} title={bodyLabel({ kind: 'stamp', id: st.id })} onClick={() => send({ kind: 'stamp', id: st.id })}>
                <StampFace id={st.id} />
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

/** 観戦中の印と、観戦している人の数 */
function LiveBadges({ watching, presence }: { watching: boolean; presence: Presence[] }) {
  const watchers = presence.filter((p) => p.watch).length;
  return (
    <>
      {watching && <span className="watchBadge">観戦中</span>}
      {watchers > 0 && <span className="watchers">観戦 {watchers} 人</span>}
    </>
  );
}

/** 終局後の再戦。席に着いた人間の全員が「もう一局」を押すか、ホストが「すぐ始める」を押すと、同じ設定で新しい対局になる。 */
function Rematch({ room, uid, isHost, presence, onVote, onStart, onLobby }: { room: Room; uid: string; isHost: boolean; presence: Presence[]; onVote: (v: boolean) => void; onStart: () => void; onLobby: () => void }) {
  const humans = room.seats.filter((s) => s.uid);
  const votes = humans.filter((s) => presence.some((p) => p.uid === s.uid && p.again === room.version)).length;
  const mine = presence.some((p) => p.uid === uid && p.again === room.version);
  const all = allWantAgain(room.seats, presence, room.version);
  const started = useRef(-1);
  // 全員そろったら、ホストが始める（version の確認があるので、二重には始まらない）
  useEffect(() => {
    if (!all || !isHost || started.current === room.version) return;
    started.current = room.version;
    onStart();
  }, [all, isHost, room.version]);
  // 新しい対局に入ったら票を下ろす
  useEffect(() => () => onVote(false), []);
  return (
    <div className="rematchBar">
      <button className={mine ? 'on' : ''} aria-pressed={mine} onClick={() => onVote(!mine)}>
        もう一局
      </button>
      <span className="votes">
        {votes} / {humans.length} 人
      </span>
      {isHost ? (
        <>
          <button onClick={onStart}>すぐ始める</button>
          <button onClick={onLobby}>ロビーに戻る</button>
        </>
      ) : (
        <span className="dim">全員がそろうか、ホストが始めると次の対局。設定を変えるときは、ホストがロビーに戻す</span>
      )}
    </div>
  );
}

/** 観戦: 部屋の番号で入り、席は取らない。操作は送れない（一言も送れない）。 */
function WatchView({ account, initial, showGroups, onExit }: { account: Account; initial: Room; showGroups: boolean; onExit: (why?: string) => void }) {
  const [room, setRoom] = useState(initial);
  const [profiles, setProfiles] = useState<Record<string, Profile>>({});
  const { live, presence, messages } = useLive(initial.code, account, true);
  useEffect(
    () =>
      watchSpectate(initial.code, (r) => {
        if (!r) return onExit('部屋が閉じられました');
        setRoom((cur) => (r.version >= cur.version ? r : cur));
      }),
    [initial.code],
  );
  const uids = room.seats.flatMap((s) => (s.uid ? [s.uid] : [])).sort().join(',');
  useEffect(() => {
    if (!uids) return;
    fetchProfiles(uids.split(','))
      .then(setProfiles)
      .catch(() => {});
  }, [uids]);
  const deck = decks[room.config.deck];
  const [error, setError] = useState('');
  const game = useMemo(() => {
    try {
      return room.state ? unpack(room.state, deck) : null;
    } catch (e) {
      setError(message(e));
      return null;
    }
  }, [room.state, deck]);
  if (room.status === 'playing' && game)
    return (
      <>
        <Game
          deck={deck}
          game={game}
          apply={() => {}}
          me={0}
          showGroups={showGroups}
          drive={false}
          canAdvance={false}
          title={`部屋 ${room.code}（観戦）`}
          avatars={room.seats.map((s) => (s.uid ? profiles[s.uid]?.avatar ?? null : null))}
          onExit={() => onExit()}
          onRestart={() => {}}
          {...({ spectate: true } as object)}
        />
        <RoomChat live={live} messages={messages} me={0} seats={room.seats} canSend={false} />
        <LiveBadges watching presence={presence} />
      </>
    );
  return (
    <main className="home online">
      <Backdrop />
      <h1 className="logo">観戦</h1>
      <section>
        <h2>部屋 {room.code}</h2>
        <p className="dim">
          {configSummary(room.config)}
        </p>
        <p>対局が始まるのを待っています…（観戦は席を取らない）</p>
        <p className="error">{error}</p>
      </section>
      <button className="start alt" onClick={() => onExit()}>
        ← 戻る
      </button>
    </main>
  );
}
