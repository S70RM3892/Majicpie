import { useEffect, useMemo, useRef, useState } from 'react';
import { decks } from '../data/decks';
import { createGame, step } from '../engine/game';
import type { Action, GameConfig } from '../engine/types';
import { nameProblem, passphraseProblem } from '../online/account';
import { currentAccount, fetchArts, fetchProfiles, pushProfile, signIn, signOut, signUp, type Account } from '../online/client';
import { createRoom, fetchMembers, fetchRoom, joinRoom, leaveRoom, pushRoom, watchRoom, type Member, type Room, type RoomConfig, type Seat } from '../online/rooms';
import { pack, unpack } from '../online/serialize';
import { loadProfile, saveProfile, type Profile } from '../profile';
import { Avatar } from './Avatar';
import { Backdrop } from './Backdrop';
import { Game } from './Game';

/** 自分の手番で考えられる時間 */
const IDLE_MS = 40000;
const CPU_NAMES = ['CPU 東', 'CPU 南', 'CPU 西', 'CPU 北'];

function message(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

function newGame(config: RoomConfig, seats: Seat[]) {
  const cfg: GameConfig = {
    melds: config.melds,
    rounds: config.rounds,
    players: seats.map((s) => ({ name: s.name, isCpu: s.uid === null, skill: s.uid === null ? config.skill : 1 })),
  };
  return pack(createGame(decks[config.deck], cfg, crypto.getRandomValues(new Int32Array(1))[0]));
}

export function Online({ config, showGroups, onExit }: { config: RoomConfig; showGroups: boolean; onExit: () => void }) {
  const [account, setAccount] = useState<Account | null | undefined>(undefined);
  const [room, setRoom] = useState<Room | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    currentAccount()
      .then(setAccount)
      .catch(() => setAccount(null));
  }, []);

  // ログインしたら、名前とアイコンをサーバーと合わせる。この端末で設定済みならそれを送り、未設定ならサーバーのものを使う。
  const [displayName, setDisplayName] = useState('');
  useEffect(() => {
    if (!account) return;
    const local = loadProfile();
    if (local && (local.name.trim() || local.avatar)) {
      const mine = { name: local.name.trim() || account.name, avatar: local.avatar, art: local.art ?? null };
      setDisplayName(mine.name);
      pushProfile(account.id, mine).catch((e) => setError(message(e)));
    } else {
      setDisplayName(account.name);
      fetchProfiles([account.id])
        .then((ps) => {
          const p = ps[account.id];
          if (!p) return pushProfile(account.id, { name: account.name, avatar: null });
          // 一枚絵は大きいので別に読む
          void fetchArts([account.id]).then((a) => saveProfile({ ...p, art: a[account.id] ?? null }));
          setDisplayName(p.name);
        })
        .catch((e) => setError(message(e)));
    }
  }, [account]);
  const player = account && { ...account, name: displayName || account.name };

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
        <AuthForm onDone={setAccount} />
        {back}
      </main>
    );
  if (room)
    return (
      <RoomView
        account={player!}
        initial={room}
        showGroups={showGroups}
        onExit={(why) => {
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
      <EnterRoom account={player!} config={config} onRoom={setRoom} />
      <p className="error">{error}</p>
      {back}
    </main>
  );
}

function AuthForm({ onDone }: { onDone: (a: Account) => void }) {
  const [name, setName] = useState('');
  const [pass, setPass] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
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
      <h2>名前と合言葉（Kioxia のアカウントがあれば、同じもので入れる）</h2>
      <input value={name} onChange={(e) => setName(e.target.value)} placeholder="名前（16 文字まで）" autoComplete="username" />
      <input value={pass} onChange={(e) => setPass(e.target.value)} placeholder="合言葉（6 文字以上）" type="password" autoComplete="current-password" />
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

function EnterRoom({ account, config, onRoom }: { account: Account; config: RoomConfig; onRoom: (r: Room) => void }) {
  const [code, setCode] = useState('');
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
        部屋を作る（{decks[config.deck].name}・{config.melds} 面子・{config.rounds} 局）
      </button>
      <h2>友達の部屋に入る</h2>
      <div className="row">
        <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5))} placeholder="部屋コード（5 文字）" />
        <button disabled={busy || code.length !== 5} onClick={() => run(joinRoom(account, code))}>
          入る
        </button>
      </div>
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
      .finally(() => (sending.current = false));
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
    const me = room.seats.findIndex((s) => s.uid === account.id);
    if (me < 0)
      return (
        <main className="home online">
        <Backdrop />
          <p>この部屋は対局中で、席がありません。</p>
          <button onClick={() => onExit()}>戻る</button>
        </main>
      );
    const apply = (a: Action) => {
      const cur = roomRef.current;
      if (!cur.state) return;
      try {
        push({ state: pack(step(unpack(cur.state, deck), a, deck)) });
      } catch {
        // 他の人の操作で状況が変わったあとの古い操作は捨てる
      }
    };
    return (
      <Game
        deck={deck}
        game={game}
        apply={apply}
        me={me}
        showGroups={showGroups}
        drive={me === room.seats.findIndex((s) => s.uid !== null)}
        idleMs={IDLE_MS}
        canAdvance={isHost}
        title={`部屋 ${room.code}`}
        avatars={room.seats.map((s) => (s.uid ? profiles[s.uid]?.avatar ?? null : null))}
        arts={room.seats.map((s) => (s.uid ? arts[s.uid] ?? null : null))}
        onExit={exit}
        onRestart={() => push({ state: newGame(room.config, room.seats) })}
      />
    );
  }

  const start = () => {
    const humans: Seat[] = members.slice(0, 4).map((m) => ({ uid: m.user_id, name: m.name }));
    const seats = [...humans, ...CPU_NAMES.slice(humans.length).map((name) => ({ uid: null, name }))];
    push({ seats, status: 'playing', state: newGame(room.config, seats) });
  };

  return (
    <main className="home online">
        <Backdrop />
      <h1 className="logo">部屋</h1>
      <section>
        <h2>部屋コード（友達に伝える）</h2>
        <p className="code">{room.code}</p>
        <p className="dim">
          {deck.name}・{room.config.melds} 面子・{room.config.rounds} 局
        </p>
        <h2>参加者（4 人に足りない席は CPU）</h2>
        <ul className="players">
          {members.map((m) => (
            <li key={m.user_id}>
              <Avatar src={profiles[m.user_id]?.avatar} name={m.name} />
              {m.name}
              {m.user_id === room.host && '（ホスト）'}
            </li>
          ))}
        </ul>
        {isHost ? (
          <button className="start" disabled={members.length === 0} onClick={start}>
            対局開始
          </button>
        ) : (
          <p>ホストが開始するのを待っています…</p>
        )}
        <p className="error">{error}</p>
      </section>
      <button className="start alt" onClick={exit}>
        ← 部屋を出る
      </button>
    </main>
  );
}
