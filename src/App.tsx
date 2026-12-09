import { useEffect, useMemo, useState, type MouseEvent } from 'react';
import { decks, type DeckKey } from './data/decks';
import { createGame, step } from './engine/game';
import type { Deck, GameConfig } from './engine/types';
import { artToAvatar, fileToArt, loadProfile, saveProfile, type Profile } from './profile';
import { YAKU } from './engine/yaku';
import { FxLayer } from './fx';
import { applySkins, CoinBar, Gacha, Locker, MetaToasts, Records, reward, setProgressSource, exportMeta, importMeta, onReward } from './meta';
import { syncSave } from './online/cloud';
import { addWeekly, flushWeekly } from './online/weekly';
import { clearDojo, DOJO_URL, dojoWeights, syncDojo, useDojo } from './dojo';
import { countGame, gamesToday, playBlock } from './sleep';
import { CPU_NAMES, cpuStyleOf } from './online/rooms';
import { usePrefs } from './settings';
import { Drill, dueCount, exportStudy, importStudy, progress, todayMisses } from './study';
import { PrefsPanel } from './ui/PrefsPanel';
import { DOJO_TOUCHED } from './ui/DojoDrawer';
import { Ranking } from './ui/Ranking';
import { weakFaces, weakItems, weightsFor } from './stats';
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
  cpuStyle: 'mix' | 'gachi' | 'roman' | 'zako';
  shibari: boolean;
  mode: 'versus' | 'coop';
  /** 卓の人数（4〜8）。5 人以上は大卓 */
  seats: number;
}

const DEFAULTS: Settings = { deck: 'english', melds: 3, rounds: 4, skill: 0.8, showGroups: true, cpuStyle: 'mix', shibari: true, mode: 'versus', seats: 4 };
const KEY = 'majicpie.settings.v1';

const STYLE_NAME = { gachi: 'ガチ', roman: 'ロマン', zako: '雑魚' } as const;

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
  // 出やすい組: この端末で間違えた牌の組と、単語道場で期限が来ている・忘れやすい語の組
  const weights = useMemo(() => {
    const mine = weightsFor(deck);
    const dojo = dojoWeights(deck);
    return (id: string) => mine(id) * dojo(id);
  }, [deck]);
  const [game, setGame] = useState(() => createGame(deck, cfg, Date.now() % 2147483647, weights));
  return <Game deck={deck} game={game} apply={(a) => setGame((g) => step(g, a, deck, weights))} me={0} avatars={[avatar, null, null, null]} arts={[art, null, null, null]} showGroups={showGroups} drive canAdvance onExit={onExit} onRestart={onRestart} />;
}

/** 全画面に重ねる層（演出・お知らせ）を足した一番外側 */
export function App() {
  useEffect(() => {
    // スキンの解放条件は、覚え具合の集計から決まる
    setProgressSource(progress);
    // 週間リーグ: 段階上げ・復習・スタンプ・対局をためておき、ログイン中にまとめて送る
    const off = onReward((ev, res) => {
      if (ev.t === 'stage') addWeekly({ stage_ups: 1, reviews: 0, stamps: res.stamps ?? 0, games: 0, wins: 0 });
      else if (ev.t === 'review') addWeekly({ stage_ups: 0, reviews: 1, stamps: res.stamps ?? 0, games: 0, wins: 0 });
      else if (ev.t === 'game') addWeekly({ stage_ups: 0, reviews: 0, stamps: 0, games: 1, wins: ev.rank === 1 ? 1 : 0 });
    });
    applySkins();
    // 毎日の最初の起動でログインのごほうび（同じ日の 2 回目以降は何も起きない）
    reward({ t: 'daily' });
    return () => void off();
  }, []);
  return (
    <>
      <Screens />
      <FxLayer />
      <MetaToasts />
    </>
  );
}

const SAVE_FNS = { exportMeta, importMeta, exportStudy, importStudy };
let lastSync = 0;

type Page = 'home' | 'book' | 'drill' | 'missDrill' | 'gacha' | 'locker' | 'records' | 'rank';

function Screens() {
  const [settings, setSettings] = useState(loadSettings);
  const [playing, setPlaying] = useState(0);
  // 招待リンク（?room=XXXXX）で開いたら、通信対戦の画面から始める
  const [invite] = useState(() => {
    const code = (new URLSearchParams(location.search).get('room') ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length !== 5) return undefined;
    history.replaceState(null, '', location.pathname);
    return code;
  });
  const [online, setOnline] = useState(() => !!invite && !playBlock());
  const [page, setPage] = useState<Page>('home');
  const [gear, setGear] = useState(false);
  const home = () => setPage('home');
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

  // 単語道場の記録を読む（同じアカウント）。道場での復習と定着もスタンプになる。
  const dojo = useDojo();
  useEffect(() => {
    if (account === null) return clearDojo();
    if (!account) return;
    syncDojo(account.id).then((d) => {
      if (d && d.uid === account.id) reward({ t: 'dojo', reviewCorrect: d.reviewCorrect, firm: d.firm });
    });
  }, [account?.id, page]);
  // 対局中に道場を閉じたら、道場の記録を読み直して定着スタンプに反映する（1 分に 1 回まで）
  useEffect(() => {
    if (!account) return;
    let last = 0;
    const on = () => {
      if (Date.now() - last < 60_000) return;
      last = Date.now();
      syncDojo(account.id).then((d) => {
        if (d && d.uid === account.id) reward({ t: 'dojo', reviewCorrect: d.reviewCorrect, firm: d.firm });
      });
    };
    window.addEventListener(DOJO_TOUCHED, on);
    return () => window.removeEventListener(DOJO_TOUCHED, on);
  }, [account?.id]);
  // 端末間の保存: ログイン中は、ホームに戻るたびに（2 分に 1 回まで）サーバーと合わせる
  const [saveNote, setSaveNote] = useState('');
  useEffect(() => {
    if (!account || page !== 'home' || playing > 0 || online) return;
    if (Date.now() - lastSync < 120_000) return;
    lastSync = Date.now();
    syncSave(account.id, SAVE_FNS)
      .then(() => {
        applySkins();
        setSaveNote('学習記録とスキンを保存した');
      })
      .catch(() => setSaveNote('保存できなかった（通信を確かめる）'));
    flushWeekly(account.id, profile.name.trim() || account.name).catch(() => undefined);
  }, [account?.id, page, playing, online]);
  /** 夜と 1 日の上限で、新しい対局を止める */
  const [block, setBlock] = useState<ReturnType<typeof playBlock>>(null);
  const tryPlay = (go: () => void) => {
    const b = playBlock();
    if (b) return setBlock(b);
    countGame();
    go();
  };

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
  const weak = useMemo(() => weakItems(deck), [deck, playing, page]);
  const due = useMemo(() => dueCount(deck.id), [deck, playing, page]);
  const misses = useMemo(() => todayMisses(deck.id), [deck, playing, page]);

  const roomConfig = { deck: settings.deck, melds: settings.melds, rounds: settings.rounds, skill: settings.skill, cpuStyle: settings.cpuStyle, shibari: settings.shibari, mode: settings.mode, seats: settings.seats };
  if (page === 'book') return <Textbook deckKey={settings.deck} melds={settings.melds} yaku={YAKU} onExit={home} />;
  if (page === 'drill') return <Drill deckKey={settings.deck} onExit={home} />;
  if (page === 'missDrill') return <Drill deckKey={settings.deck} faces={misses} title="今日まちがえた牌の特訓" onExit={home} />;
  if (page === 'gacha') return <Gacha onExit={home} />;
  if (page === 'locker') return <Locker onExit={home} />;
  if (page === 'records') return <Records onExit={home} />;
  if (page === 'rank') return <Ranking onExit={home} onLogin={home} />;
  if (online) return <Online config={roomConfig} showGroups={settings.showGroups} account={account} onAccount={setAccount} save={SAVE_FNS} joinCode={invite} onExit={() => setOnline(false)} />;
  if (playing > 0) {
    const cfg: GameConfig = {
      melds: settings.melds,
      rounds: settings.rounds,
      shibari: settings.shibari,
      mode: settings.mode,
      players: [
        { name: profile.name.trim() || 'あなた', isCpu: false, skill: 1, weak: [...weakFaces(deck.id)].slice(0, 60) },
        ...CPU_NAMES.slice(1, Math.min(8, Math.max(4, settings.seats))).map((name, k) => ({ name: `${name}（${STYLE_NAME[cpuStyleOf(settings.cpuStyle, k)]}）`, isCpu: true, skill: settings.mode === 'coop' ? Math.max(0.9, settings.skill) : settings.skill, style: cpuStyleOf(settings.cpuStyle, k) })),
      ],
    };
    return <LocalGame key={playing} deck={deck} cfg={cfg} avatar={profile.avatar} art={profile.art ?? null} showGroups={settings.showGroups} onExit={() => setPlaying(0)} onRestart={() => tryPlay(() => setPlaying(playing + 1))} />;
  }

  return (
    <main className="home">
      <Backdrop />
      <CoinBar />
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
          <p className="dim">ログインすると、友達との通信対戦とランキングが使え、単語道場の復習がここのスタンプになる。CPU との対局と特訓は、ログインなしでも遊べる。</p>
        </div>
      )}
      {account && (
        <p className="account">
          <b>{account.name}</b> でログイン中
          <button onClick={() => signOut().then(() => setAccount(null))}>ログアウト</button>
          {saveNote && <small className="saveNote">{saveNote}</small>}
        </p>
      )}
      {account && (
        <section className="dojoCard">
          <h2>単語道場</h2>
          {dojo.uid === account.id && dojo.seen > 0 ? (
            <p>
              期限の来ている語 <b>{dojo.due}</b>・定着した語 <b>{dojo.firm}</b>・今日の解答 <b>{dojo.today}</b>
              <br />
              <small>期限の来ている語と忘れやすい語は、英単語の対局で出やすくなる。道場での復習の正答と定着もスタンプになる。</small>
            </p>
          ) : (
            <p>
              <small>同じアカウントで単語道場を使うと、復習がここのスタンプになり、道場で期限の来た語が対局に出やすくなる。</small>
            </p>
          )}
          <a className="dojoLink" href={DOJO_URL} target="_blank" rel="noreferrer">
            単語道場を開く
          </a>
        </section>
      )}
      {block && (
        <div className="overlay" onClick={() => setBlock(null)}>
          <div className="modal sleepStop" onClick={(e) => e.stopPropagation()}>
            <h2>{block.title}</h2>
            <p>{block.text}</p>
            {block.kind === 'limit' && (
              <button
                className="go"
                onClick={() => {
                  setBlock(null);
                  setPage(misses.length ? 'missDrill' : 'drill');
                }}
              >
                特訓する
              </button>
            )}
            <button className="pass" onClick={() => setBlock(null)}>
              閉じる
            </button>
          </div>
        </div>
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
              ['englishKyodai', '英単語（京大）'],
              ['englishHard', '英単語（B2 以上）'],
              ['chemistry', '化学'],
              ['kobun', '古文単語'],
              ['math', '数学の公式'],
              ['physics', '物理の公式'],
            ] as [DeckKey, string][]
          }
          onChange={(v) => set({ deck: v })}
        />
        <h2>遊び方</h2>
        <Choice
          value={settings.mode}
          options={
            [
              ['versus', '対戦'],
              ['coop', '協力（全員で目標の点を目指す）'],
            ] as [Settings['mode'], string][]
          }
          onChange={(v) => set({ mode: v })}
        />
        <h2>卓の人数</h2>
        <Choice
          value={settings.seats}
          options={[
            [4, '4 人'],
            [5, '5 人'],
            [6, '6 人'],
            [7, '7 人'],
            [8, '8 人'],
          ]}
          onChange={(v) => set({ seats: v })}
        />
        {settings.seats > 4 && <p className="dim">大卓: 同じ牌が 3 枚ずつに増えて面子がそろいやすく、1 局が早く決まる。ツモの和了は他の全員が等分で払う。</p>}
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
        <h2>CPU の性格</h2>
        <Choice
          value={settings.cpuStyle}
          options={
            [
              ['mix', 'ばらばら'],
              ['gachi', 'ガチ（最短で和了る）'],
              ['roman', 'ロマン（高い役を狙う）'],
              ['zako', '雑魚（打ち方が雑）'],
            ] as [Settings['cpuStyle'], string][]
          }
          onChange={(v) => set({ cpuStyle: v })}
        />
        <h2>1 役しばり</h2>
        <Choice
          value={settings.shibari}
          options={[
            [true, 'あり（役が無いと和了れない）'],
            [false, 'なし'],
          ]}
          onChange={(v) => set({ shibari: v })}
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
        <button className="start" onClick={() => tryPlay(() => setPlaying(1))}>
          CPU と対局
        </button>
        <button
          className="start alt"
          onClick={() => {
            // 名前と絵を変えていたら、対戦相手に見えるようサーバーへ送ってから入る
            if (account) pushProfile(account.id, { name: profile.name.trim() || account.name, avatar: profile.avatar, art: profile.art ?? null }).catch(() => undefined);
            const b = playBlock();
            if (b) return setBlock(b);
            setOnline(true);
          }}
        >
          友達とオンライン対戦
        </button>
      </section>

      <section>
        <h2>覚える</h2>
        <div className="menu">
          <button className="tileBtn drill" onClick={() => setPage('drill')}>
            <b>特訓</b>
            <small>{due > 0 ? `今日の復習 ${due} 枚` : '短時間で覚える'}</small>
          </button>
          {misses.length > 0 && (
            <button className="tileBtn drill" onClick={() => setPage('missDrill')}>
              <b>今日の誤答</b>
              <small>{misses.length} 枚をやり直す</small>
            </button>
          )}
          <button className="tileBtn book" onClick={() => setPage('book')}>
            <b>教科書</b>
            <small>勝ち方・役・組の一覧</small>
          </button>
        </div>
        <h2>ごほうび</h2>
        <div className="menu">
          <button className="tileBtn gacha" onClick={() => setPage('gacha')}>
            <b>ごほうび</b>
            <small>箱・交換所・条件つき</small>
          </button>
          <button className="tileBtn locker" onClick={() => setPage('locker')}>
            <b>着せ替え</b>
            <small>牌・卓・背景</small>
          </button>
          <button className="tileBtn records" onClick={() => setPage('records')}>
            <b>記録・実績</b>
            <small>レベルと実績</small>
          </button>
          <button className="tileBtn rank" onClick={() => setPage('rank')}>
            <b>ランキング</b>
            <small>友達と比べる</small>
          </button>
          <button className="tileBtn gear" onClick={() => setGear(true)}>
            <b>便利設定</b>
            <small>アシスト・演出・色弱サポート</small>
          </button>
        </div>
      </section>
      {gear && <PrefsPanel onClose={() => setGear(false)} />}

      <section>
        <h2>遊び方</h2>
        <ul className="rules">
          <li>同じ組の牌 3 枚で面子、2 枚で雀頭。面子を規定数と雀頭 1 つそろえると和了。</li>
          <li>{deck.typed ? '組は「同じ概念の語（同義語・言い換え）」。' : '組は「同じ仲間」（同じ性質の物質、同じ単元の公式、意味の近い古語など）。'}</li>
          <li>ツモるたびに 4 択の問題が出る。間違えると、その牌はツモ切りになる。</li>
          <li>ポン・ロンも、その牌の問題に正解しないと成立しない。</li>
          <li>対局は横画面で行う。和了すると、設定した画像のカットインが出る。</li>
          <li>聴牌したらリーチできる（ポンしていないとき）。1000 点を場に出し、手を変えられなくなる代わりに、役が付く。</li>
          <li>役は {YAKU.length} 種類。刻印の色や形をそろえる、同じ組を集める、正解を続ける、などで点が大きく伸びる。一覧は教科書にある。</li>
          <li>協力戦: 全員が仲間。ロンは無く、和了の点を足して目標（1 局あたり 8000 点）を目指す。人間の誤答 5 回でその局は流れる。</li>
          <li>1 役しばり: 「和了」と「ドラ」以外の役が 1 つ無いと和了れない（設定で外せる）。</li>
          <li>スキンは「定着スタンプ」でだけ開く。スタンプは、期限の来た牌を思い出せて段階が上がったときにだけ増える（勝ち負けやログインでは増えない）。</li>
          <li>対局は 1 日 {prefs.dailyGames > 0 ? `${prefs.dailyGames} 局まで` : '何局でも'}（今日 {gamesToday()} 局）。23 時からは始められない。どちらも便利設定で変えられる。</li>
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
