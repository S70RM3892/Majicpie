// 通信対戦のロビー: 招待・席・準備・一言・対局の設定を 1 画面で。
// 設定はホストだけが変えられ、全員の画面にすぐ映る。
import { useEffect, useState, type CSSProperties } from 'react';
import { decks, type DeckKey } from '../data/decks';
import { PHRASES, STAMPS, type ChatBody, type ChatMessage, type Live, type Presence } from '../online/chat';
import { cpuStyleOf, orderMembers, seatsFor, tableSize, type Member, type Room, type RoomConfig } from '../online/rooms';
import type { Profile } from '../profile';
import { Avatar } from './Avatar';
import { Backdrop } from './Backdrop';
import { SEAT_COLORS, WINDS } from './seating';

const STYLE_NAME = { gachi: 'ガチ', roman: 'ロマン', zako: '雑魚' } as const;

const DECKS: [DeckKey, string][] = [
  ['english', '英単語'],
  ['englishKyodai', '英単語（京大）'],
  ['englishHard', '英単語（難）'],
  ['chemistry', '化学'],
  ['kobun', '古文単語'],
  ['math', '数学の公式'],
  ['physics', '物理の公式'],
];

/** 設定の 1 行ぶんの定義。get は今の値、label は一覧に出す文字 */
interface Row<T> {
  title: string;
  options: [T, string][];
  get: (c: RoomConfig) => T;
  set: (v: T) => Partial<RoomConfig>;
  /** この行を出すか（協力戦だけの設定など） */
  when?: (c: RoomConfig) => boolean;
}
function row<T>(r: Row<T>): Row<unknown> {
  return r as unknown as Row<unknown>;
}

const ROWS: Row<unknown>[] = [
  row<DeckKey>({ title: 'デッキ', options: DECKS.filter(([k]) => decks[k]).map(([k, fallback]) => [k, decks[k]?.name ?? fallback]), get: (c) => c.deck, set: (v) => ({ deck: v }) }),
  row<'versus' | 'coop'>({ title: '遊び方', options: [['versus', '対戦'], ['coop', '協力']], get: (c) => c.mode ?? 'versus', set: (v) => ({ mode: v }) }),
  row<number>({ title: '卓の人数', options: [[4, '4 人'], [5, '5 人'], [6, '6 人'], [7, '7 人'], [8, '8 人']], get: (c) => tableSize(c), set: (v) => ({ seats: v }) }),
  row<number>({ title: '手牌', options: [[2, 'ミニ（2 面子）'], [3, '標準（3 面子）'], [4, '本格（4 面子）']], get: (c) => c.melds, set: (v) => ({ melds: v }) }),
  row<number>({ title: '局数', options: [[1, '1 局'], [2, '2 局'], [4, '4 局'], [8, '8 局']], get: (c) => c.rounds, set: (v) => ({ rounds: v }) }),
  row<number>({ title: '考える時間', options: [[20, '20 秒'], [40, '40 秒'], [60, '60 秒'], [120, '2 分']], get: (c) => c.thinkSec ?? 40, set: (v) => ({ thinkSec: v }) }),
  row<boolean>({ title: '1 役しばり', options: [[true, 'あり'], [false, 'なし']], get: (c) => c.shibari ?? true, set: (v) => ({ shibari: v }) }),
  row<number>({ title: '開始の点', options: [[10000, '10,000'], [25000, '25,000'], [50000, '50,000']], get: (c) => c.startScore ?? 25000, set: (v) => ({ startScore: v }), when: (c) => c.mode !== 'coop' }),
  row<number>({ title: '誤答の許し（1 局）', options: [[3, '3 回'], [5, '5 回'], [8, '8 回']], get: (c) => c.coopLives ?? 5, set: (v) => ({ coopLives: v }), when: (c) => c.mode === 'coop' }),
  row<'join' | 'random'>({ title: '席順', options: [['join', '下の並びのまま'], ['random', '毎回混ぜる']], get: (c) => c.seating ?? 'join', set: (v) => ({ seating: v }) }),
  row<number>({ title: 'CPU の正答率', options: [[0.6, '60%'], [0.8, '80%'], [0.95, '95%']], get: (c) => c.skill, set: (v) => ({ skill: v }) }),
  row<NonNullable<RoomConfig['cpuStyle']>>({ title: 'CPU の性格', options: [['mix', 'ばらばら'], ['gachi', 'ガチ'], ['roman', 'ロマン'], ['zako', '雑魚']], get: (c) => c.cpuStyle ?? 'mix', set: (v) => ({ cpuStyle: v }) }),
];

/** 設定の要約（1 行）。部屋を作る前・観戦の待ち画面でも使う */
export function configSummary(c: RoomConfig): string {
  return ROWS.filter((r) => !r.when || r.when(c))
    .slice(0, 6)
    .map((r) => r.options.find(([v]) => v === r.get(c))?.[1] ?? String(r.get(c)))
    .join('・');
}

function copy(text: string): Promise<boolean> {
  return (navigator.clipboard?.writeText(text) ?? Promise.reject(new Error('no clipboard'))).then(
    () => true,
    () => false,
  );
}

export function inviteUrl(code: string): string {
  return `${location.origin}${location.pathname}?room=${code}`;
}

export function Lobby({
  room,
  members,
  profiles,
  presence,
  messages,
  live,
  uid,
  error,
  onConfig,
  onStart,
  onExit,
}: {
  room: Room;
  members: Member[];
  profiles: Record<string, Profile>;
  presence: Presence[];
  messages: ChatMessage[];
  live: Live | null;
  uid: string;
  error: string;
  onConfig: (patch: Partial<RoomConfig>) => void;
  onStart: () => void;
  onExit: () => void;
}) {
  const cfg = room.config;
  const isHost = room.host === uid;
  const [note, setNote] = useState('');
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!note) return;
    const id = setTimeout(() => setNote(''), 1800);
    return () => clearTimeout(id);
  }, [note]);
  // 準備の印は presence で配る（ホストはいつも準備済み）
  useEffect(() => live?.track({ ready: ready || isHost }), [live, ready, isHost]);
  // ロビーを離れたら（対局が始まったら）印を下ろす
  useEffect(() => () => live?.track({ ready: false }), [live]);

  const bench = cfg.bench ?? [];
  const ordered = orderMembers(cfg, members);
  const players = ordered.filter((m) => !bench.includes(m.user_id));
  const size = tableSize(cfg);
  const seated = players.slice(0, size);
  const waiting = [...players.slice(size), ...ordered.filter((m) => bench.includes(m.user_id))];
  const preview = seatsFor({ ...cfg, seating: 'join' }, members);
  const isReady = (id: string) => id === room.host || presence.some((p) => p.uid === id && p.ready);
  const online = (id: string) => presence.some((p) => p.uid === id);
  const readyCount = seated.filter((m) => isReady(m.user_id)).length;

  const move = (id: string, d: -1 | 1) => {
    const ids = ordered.map((m) => m.user_id);
    const i = ids.indexOf(id);
    const j = i + d;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    onConfig({ order: ids });
  };
  const toggleBench = (id: string) => onConfig({ bench: bench.includes(id) ? bench.filter((b) => b !== id) : [...bench, id] });
  const shuffle = () => {
    const ids = ordered.map((m) => m.user_id);
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    onConfig({ order: ids });
  };
  const share = () => {
    const url = inviteUrl(room.code);
    const data = { title: 'Majicpie', text: `Majicpie の部屋 ${room.code} に入って`, url };
    if (navigator.share) navigator.share(data).catch(() => undefined);
    else void copy(url).then((ok) => setNote(ok ? '招待リンクをコピーした' : url));
  };
  const say = (b: ChatBody) => live?.send(b);
  const rows = ROWS.filter((r) => !r.when || r.when(cfg));
  const nameOf = (id: string) => members.find((m) => m.user_id === id)?.name ?? '？';

  return (
    <main className="home online lobby">
      <Backdrop />
      <h1 className="logo">ロビー</h1>
      <section className="lobbyInvite">
        <h2>部屋コード</h2>
        <p className="code">{room.code}</p>
        <div className="row">
          <button onClick={() => void copy(room.code).then((ok) => setNote(ok ? 'コードをコピーした' : 'コピーできなかった'))}>コードをコピー</button>
          <button onClick={share}>招待リンクを送る</button>
        </div>
        <p className="dim">{note || 'リンクを開いた友達は、ログインするとそのままこの部屋に入る。'}</p>
      </section>

      <section>
        <h2>
          席<small>（{size} 人に足りない席は CPU{size > 4 && '。5 人以上は大卓: 同じ牌が 3 枚に増えて、面子がそろいやすい'}）</small>
        </h2>
        <ul className="lobbySeats">
          {preview.map((s, i) => {
            const cpu = s.uid === null;
            const id = s.uid ?? '';
            return (
              <li key={s.uid ?? `cpu${i}`} className={cpu ? 'cpu' : isReady(id) ? 'ready' : ''} style={{ '--pc': SEAT_COLORS[i] } as CSSProperties}>
                <span className="wind">{cfg.seating === 'random' ? '？' : WINDS[i]}</span>
                <Avatar src={cpu ? null : profiles[id]?.avatar} name={s.name} cpu={cpu} />
                <span className="nm">
                  <b>{cpu ? `${s.name}（${STYLE_NAME[cpuStyleOf(cfg.cpuStyle, i)]}）` : s.name}</b>
                  <small>
                    {cpu ? `正答率 ${Math.round((cfg.mode === 'coop' ? Math.max(0.9, cfg.skill) : cfg.skill) * 100)}%` : id === room.host ? 'ホスト' : !online(id) ? '接続待ち' : isReady(id) ? '準備 OK' : '準備中'}
                    {id === uid && '・自分'}
                  </small>
                </span>
                {isHost && !cpu && (
                  <span className="ops">
                    <button aria-label="前の席へ" disabled={i === 0} onClick={() => move(id, -1)}>
                      ↑
                    </button>
                    <button aria-label="後ろの席へ" disabled={i >= seated.length - 1 && waiting.length === 0} onClick={() => move(id, 1)}>
                      ↓
                    </button>
                    {id !== uid && <button onClick={() => toggleBench(id)}>観戦へ</button>}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
        {waiting.length > 0 && (
          <>
            <h2>観戦</h2>
            <ul className="lobbySeats bench">
              {waiting.map((m) => (
                <li key={m.user_id}>
                  <Avatar src={profiles[m.user_id]?.avatar} name={m.name} />
                  <span className="nm">
                    <b>{m.name}</b>
                    <small>{bench.includes(m.user_id) ? '観戦' : '席が空くのを待っている'}</small>
                  </span>
                  {isHost && bench.includes(m.user_id) && (
                    <span className="ops">
                      <button onClick={() => toggleBench(m.user_id)}>席へ</button>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
        {isHost && seated.length > 1 && (
          <button className="mini" onClick={shuffle}>
            席を混ぜる
          </button>
        )}
      </section>

      <section>
        <h2>
          対局の設定<small>{isHost ? '（押すと全員の画面に映る）' : '（ホストが決める）'}</small>
        </h2>
        {isHost ? (
          rows.map((r) => (
            <div className="lobbyRow" key={r.title}>
              <span className="t">{r.title}</span>
              <div className="choice">
                {r.options.map(([v, label]) => (
                  <button key={label} className={v === r.get(cfg) ? 'on' : ''} onClick={() => onConfig(r.set(v))}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
          ))
        ) : (
          <dl className="lobbyView">
            {rows.map((r) => (
              <div key={r.title}>
                <dt>{r.title}</dt>
                <dd>{r.options.find(([v]) => v === r.get(cfg))?.[1] ?? String(r.get(cfg))}</dd>
              </div>
            ))}
          </dl>
        )}
      </section>

      <section>
        <h2>一言</h2>
        <ul className="lobbyLog" aria-live="polite">
          {messages.slice(-5).map((m) => (
            <li key={`${m.uid}:${m.at}`}>
              <b>{nameOf(m.uid)}</b>
              {m.body.kind === 'phrase' ? PHRASES[m.body.id] : (STAMPS.find((s) => s.id === m.body.id)?.text ?? '')}
            </li>
          ))}
          {messages.length === 0 && <li className="dim">まだ何も無い</li>}
        </ul>
        <div className="lobbyPhrases">
          {PHRASES.map((p, i) => (
            <button key={p} onClick={() => say({ kind: 'phrase', id: i })}>
              {p}
            </button>
          ))}
        </div>
      </section>

      <div className="lobbyBar">
        <button className="start alt" onClick={onExit}>
          ← 出る
        </button>
        {isHost ? (
          <button className="start" disabled={members.length === 0} onClick={onStart}>
            対局開始{seated.length > 1 && `（準備 ${readyCount} / ${seated.length}）`}
          </button>
        ) : bench.includes(uid) ? (
          <span className="waitNote">観戦で参加する。ホストの開始を待っている…</span>
        ) : (
          <button className={`start ${ready ? 'on' : ''}`} aria-pressed={ready} onClick={() => setReady((v) => !v)}>
            {ready ? '準備 OK（ホストの開始待ち）' : '準備 OK にする'}
          </button>
        )}
      </div>
      <p className="error">{error}</p>
    </main>
  );
}
