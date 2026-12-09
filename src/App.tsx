import { useEffect, useMemo, useState, type MouseEvent } from 'react';
import { decks, type DeckKey } from './data/decks';
import { createGame, step } from './engine/game';
import type { Deck, GameConfig } from './engine/types';
import { artToAvatar, fileToArt, loadProfile, saveProfile, type Profile } from './profile';
import { usePrefs } from './settings';
import { weakItems, weightsFor } from './stats';
import { Avatar } from './ui/Avatar';
import { Backdrop } from './ui/Backdrop';
import { Cutin, Game } from './ui/Game';
import { currentAccount, fetchArts, fetchProfiles, pushProfile, signOut, type Account } from './online/client';
import { AuthForm, Online } from './ui/Online';
import { Textbook } from './ui/Textbook';

interface Settings {
  deck: DeckKey;
  melds: number;
  rounds: number;
  skill: number;
  showGroups: boolean;
}

const DEFAULTS: Settings = { deck: 'english', melds: 3, rounds: 4, skill: 0.8, showGroups: true };
const KEY = 'majicpie.settings.v1';

function loadSettings(): Settings {
  try {
    const s = { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>) };
    return s.deck in decks ? s : DEFAULTS;
  } catch {
    return DEFAULTS;
  }
}

function Choice<T>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="choice">
      {options.map(([v, label]) => (
        <button key={label} className={v === value ? 'on' : ''} onClick={() => onChange(v)}>
          {label}
        </button>
      ))}
    </div>
  );
}

/** 端末 1 台で CPU と打つ対局 */
function LocalGame({ deck, cfg, avatar, art, showGroups, onExit, onRestart }: { deck: Deck; cfg: GameConfig; avatar: string | null; art: string | null; showGroups: boolean; onExit: () => void; onRestart: () => void }) {
  const weights = useMemo(() => weightsFor(deck), [deck]);
  const [game, setGame] = useState(() => createGame(deck, cfg, Date.now() % 2147483647, weights));
  return <Game deck={deck} game={game} apply={(a) => setGame((g) => step(g, a, deck, weights))} me={0} avatars={[avatar, null, null, null]} arts={[art, null, null, null]} showGroups={showGroups} drive canAdvance onExit={onExit} onRestart={onRestart} />;
}

export function App() {
  const [settings, setSettings] = useState(loadSettings);
  const [playing, setPlaying] = useState(0);
  const [online, setOnline] = useState(false);
  const [book, setBook] = useState(false);
  const [profile, setProfileState] = useState<Profile>(() => loadProfile() ?? { name: '', avatar: null });
  const [profileError, setProfileError] = useState('');
  const [tryCutin, setTryCutin] = useState(0);
  useEffect(() => {
    if (!tryCutin) return;
    const id = setTimeout(() => setTryCutin(0), 3000);
    return () => clearTimeout(id);
  }, [tryCutin]);
  // アカウント: ログインはホームで行う。通信対戦とランキングで使う。
  const [account, setAccount] = useState<Account | null | undefined>(undefined);
  useEffect(() => {
    currentAccount()
      .then(setAccount)
      .catch(() => setAccount(null));
  }, []);
  // ログインしたら、名前と絵をサーバーと合わせる。この端末で設定済みならそれを送り、未設定ならサーバーのものを使う。
  useEffect(() => {
    if (!account) return;
    const local = loadProfile();
    if (local && (local.name.trim() || local.avatar)) {
      pushProfile(account.id, { name: local.name.trim() || account.name, avatar: local.avatar, art: local.art ?? null }).catch((e: Error) => setProfileError(e.message));
      return;
    }
    fetchProfiles([account.id])
      .then(async (ps) => {
        const p = ps[account.id];
        if (!p) {
          setProfile({ name: account.name, avatar: null });
          return pushProfile(account.id, { name: account.name, avatar: null });
        }
        // 一枚絵は大きいので別に読む
        const arts = await fetchArts([account.id]).catch(() => ({}) as Record<string, string | null>);
        setProfile({ ...p, art: arts[account.id] ?? null });
      })
      .catch((e: Error) => setProfileError(e.message));
  }, [account?.id]);

  // 画面全体に効く設定は <html> のクラスで切り替える
  const prefs = usePrefs();
  useEffect(() => {
    document.documentElement.classList.toggle('bigText', prefs.bigText);
    document.documentElement.classList.toggle('colorSafe', prefs.colorSafe);
  }, [prefs.bigText, prefs.colorSafe]);
  const setProfile = (p: Profile) => {
    setProfileState(p);
    saveProfile(p);
  };
  const fail = (e: Error) => setProfileError(e.message);
  /** 画像を選ぶと、カットイン用の一枚絵と、そこから切り出した丸アイコンの両方を作る */
  const pickArt = (file: File | undefined) => {
    if (!file) return;
    setProfileError('');
    const focus: [number, number] = [0.5, 0.4];
    fileToArt(file)
      .then(async (art) => setProfile({ ...profile, art, focus, avatar: await artToAvatar(art, focus) }))
      .catch(fail);
  };
  /** 一枚絵の上を押した位置を、丸アイコンの中心にする */
  const pickFocus = (e: MouseEvent<HTMLDivElement>) => {
    if (!profile.art) return;
    const r = e.currentTarget.getBoundingClientRect();
    const focus: [number, number] = [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
    artToAvatar(profile.art, focus)
      .then((avatar) => setProfile({ ...profile, focus, avatar }))
      .catch(fail);
  };
  const set = (patch: Partial<Settings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // 保存できなくても遊べる
    }
  };
  const deck = decks[settings.deck];
  const weak = useMemo(() => weakItems(deck), [deck, playing]);

  const roomConfig = { deck: settings.deck, melds: settings.melds, rounds: settings.rounds, skill: settings.skill };
  if (book) return <Textbook deckKey={settings.deck} melds={settings.melds} onExit={() => setBook(false)} />;
  if (online) return <Online config={roomConfig} showGroups={settings.showGroups} account={account} onAccount={setAccount} onExit={() => setOnline(false)} />;
  if (playing > 0) {
    const cfg: GameConfig = {
      melds: settings.melds,
      rounds: settings.rounds,
      players: [
        { name: profile.name.trim() || 'あなた', isCpu: false, skill: 1 },
        ...['CPU 南', 'CPU 西', 'CPU 北'].map((name) => ({ name, isCpu: true, skill: settings.skill })),
      ],
    };
    return <LocalGame key={playing} deck={deck} cfg={cfg} avatar={profile.avatar} art={profile.art ?? null} showGroups={settings.showGroups} onExit={() => setPlaying(0)} onRestart={() => setPlaying(playing + 1)} />;
  }

  return (
    <main className="home">
      <Backdrop />
      <h1 className="logo">
        Majicpie
        <span className="sign">
          {[...'受験麻雀'].map((ch) => (
            <i key={ch}>{ch}</i>
          ))}
        </span>
      </h1>
      {account === null && (
        <div className="login">
          <AuthForm onDone={setAccount} />
          <p className="dim">ログインすると、友達との通信対戦とランキングが使える。CPU との対局と特訓は、ログインなしでも遊べる。</p>
        </div>
      )}
      {account && (
        <p className="account">
          <b>{account.name}</b> でログイン中
          <button onClick={() => signOut().then(() => setAccount(null))}>ログアウト</button>
        </p>
      )}
      <section className="me">
        <div className={`artBox ${profile.art ? '' : 'empty'}`} onClick={pickFocus}>
          {profile.art ? (
            <>
              <img src={profile.art} alt="" />
              <i className="focus" style={{ left: `${(profile.focus?.[0] ?? 0.5) * 100}%`, top: `${(profile.focus?.[1] ?? 0.4) * 100}%` }} />
              <span className="tip">和了のカットインに出る絵。押した位置が丸アイコンになる</span>
            </>
          ) : (
            <span>和了のカットインに出す画像を選ぶ（横長の絵がおすすめ）</span>
          )}
        </div>
        <div className="profile">
          <Avatar src={profile.avatar} name={profile.name || 'あなた'} />
          <div className="fields">
            <input type="text" value={profile.name} maxLength={16} placeholder="名前（16 文字まで）" onChange={(e) => setProfile({ ...profile, name: e.target.value })} />
            <div className="row">
              <label className="file">
                画像を選ぶ
                <input type="file" accept="image/*" onChange={(e) => pickArt(e.target.files?.[0])} />
              </label>
              {profile.art && <button onClick={() => setProfile({ ...profile, art: null, avatar: null })}>消す</button>}
              <button className="tryCutin" onClick={() => setTryCutin(tryCutin + 1)}>
                カットインを試す
              </button>
            </div>
            {profileError && <span className="error">{profileError}</span>}
          </div>
        </div>
      </section>

      {tryCutin > 0 && (
        <Cutin
          key={tryCutin}
          result={{ type: tryCutin % 2 ? 'ron' : 'tsumo', winner: 0, yaku: [], total: 3000, deltas: [], tier: 0 }}
          name={profile.name.trim() || 'あなた'}
          art={profile.art}
          avatar={profile.avatar}
          cpu={false}
          onDone={() => setTryCutin(0)}
        />
      )}

      <section>
        <h2>牌</h2>
        <Choice
          value={settings.deck}
          options={
            [
              ['english', '英単語'],
              ['englishHard', '英単語（B2 以上）'],
              ['chemistry', '化学'],
            ] as [DeckKey, string][]
          }
          onChange={(v) => set({ deck: v })}
        />
        <h2>手牌</h2>
        <Choice
          value={settings.melds}
          options={[
            [2, 'ミニ（2 面子）'],
            [3, '標準（3 面子）'],
            [4, '本格（4 面子）'],
          ]}
          onChange={(v) => set({ melds: v })}
        />
        <h2>局数</h2>
        <Choice
          value={settings.rounds}
          options={[
            [1, '1 局'],
            [2, '2 局'],
            [4, '4 局'],
          ]}
          onChange={(v) => set({ rounds: v })}
        />
        <h2>CPU の正答率</h2>
        <Choice
          value={settings.skill}
          options={[
            [0.6, '60%'],
            [0.8, '80%'],
            [0.95, '95%'],
          ]}
          onChange={(v) => set({ skill: v })}
        />
        <h2>組の表示</h2>
        <Choice
          value={settings.showGroups}
          options={[
            [true, 'あり（刻印と名前）'],
            [false, 'なし（自分で見抜く）'],
          ]}
          onChange={(v) => set({ showGroups: v })}
        />
        <button className="start" onClick={() => setPlaying(1)}>
          CPU と対局
        </button>
        <button
          className="start alt"
          onClick={() => {
            // 名前と絵を変えていたら、対戦相手に見えるようサーバーへ送ってから入る
            if (account) pushProfile(account.id, { name: profile.name.trim() || account.name, avatar: profile.avatar, art: profile.art ?? null }).catch(() => undefined);
            setOnline(true);
          }}
        >
          友達とオンライン対戦
        </button>
        <button className="start book" onClick={() => setBook(true)}>
          和了れる教科書
        </button>
      </section>

      <section>
        <h2>遊び方</h2>
        <ul className="rules">
          <li>同じ組の牌 3 枚で面子、2 枚で雀頭。面子を規定数と雀頭 1 つそろえると和了。</li>
          <li>{settings.deck === 'chemistry' ? '組は「同じ性質・同じ分類の物質」。' : '組は「同じ概念の語（同義語・派生語）」。'}</li>
          <li>ツモるたびに 4 択の問題が出る。間違えると、その牌はツモ切りになる。</li>
          <li>ポン・ロンも、その牌の問題に正解しないと成立しない。</li>
          <li>対局は横画面で行う。和了すると、設定した画像のカットインが出る。</li>
          <li>聴牌したらリーチできる（ポンしていないとき）。1000 点を場に出し、手を変えられなくなる代わりに、和了で +1000、一発で +500。</li>
          <li>役: 和了 1000 / 門前 1000 / リーチ 1000 / 一発 500 / ツモ 500 / 全問正解 500 / 速攻 500。</li>
          <li>間違えた牌を含む組は、次の対局から出やすくなる。</li>
        </ul>
      </section>

      {weak.length > 0 && (
        <section>
          <h2>苦手な牌（{deck.name}）</h2>
          <table className="weak">
            <tbody>
              {weak.map((w) => (
                <tr key={w.face}>
                  <th>{w.face}</th>
                  <td>{w.answer}</td>
                  <td className="dim">{w.label}</td>
                  <td className="dim">誤 {w.ng}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </main>
  );
}
