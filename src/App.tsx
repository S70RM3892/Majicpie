import { useMemo, useState } from 'react';
import { decks, type DeckKey } from './data/decks';
import { createGame, step } from './engine/game';
import type { Deck, GameConfig } from './engine/types';
import { fileToAvatar, loadProfile, saveProfile, type Profile } from './profile';
import { weakItems, weightsFor } from './stats';
import { Avatar } from './ui/Avatar';
import { Game } from './ui/Game';
import { Online } from './ui/Online';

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
function LocalGame({ deck, cfg, avatar, showGroups, onExit, onRestart }: { deck: Deck; cfg: GameConfig; avatar: string | null; showGroups: boolean; onExit: () => void; onRestart: () => void }) {
  const weights = useMemo(() => weightsFor(deck), [deck]);
  const [game, setGame] = useState(() => createGame(deck, cfg, Date.now() % 2147483647, weights));
  return <Game deck={deck} game={game} apply={(a) => setGame((g) => step(g, a, deck, weights))} me={0} avatars={[avatar, null, null, null]} showGroups={showGroups} drive canAdvance onExit={onExit} onRestart={onRestart} />;
}

export function App() {
  const [settings, setSettings] = useState(loadSettings);
  const [playing, setPlaying] = useState(0);
  const [online, setOnline] = useState(false);
  const [profile, setProfileState] = useState<Profile>(() => loadProfile() ?? { name: '', avatar: null });
  const [profileError, setProfileError] = useState('');
  const setProfile = (p: Profile) => {
    setProfileState(p);
    saveProfile(p);
  };
  const pickAvatar = (file: File | undefined) => {
    if (!file) return;
    setProfileError('');
    fileToAvatar(file)
      .then((avatar) => setProfile({ ...profile, avatar }))
      .catch((e: Error) => setProfileError(e.message));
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
  if (online) return <Online config={roomConfig} showGroups={settings.showGroups} onExit={() => setOnline(false)} />;
  if (playing > 0) {
    const cfg: GameConfig = {
      melds: settings.melds,
      rounds: settings.rounds,
      players: [
        { name: profile.name.trim() || 'あなた', isCpu: false, skill: 1 },
        ...['CPU 南', 'CPU 西', 'CPU 北'].map((name) => ({ name, isCpu: true, skill: settings.skill })),
      ],
    };
    return <LocalGame key={playing} deck={deck} cfg={cfg} avatar={profile.avatar} showGroups={settings.showGroups} onExit={() => setPlaying(0)} onRestart={() => setPlaying(playing + 1)} />;
  }

  return (
    <main className="home">
      <h1>
        Majicpie <small>受験麻雀</small>
      </h1>
      <section>
        <div className="profile">
          <Avatar src={profile.avatar} name={profile.name || 'あなた'} />
          <div className="fields">
            <input type="text" value={profile.name} maxLength={16} placeholder="名前（16 文字まで）" onChange={(e) => setProfile({ ...profile, name: e.target.value })} />
            <div>
              <label className="file">
                アイコン画像を選ぶ
                <input type="file" accept="image/*" onChange={(e) => pickAvatar(e.target.files?.[0])} />
              </label>
              {profile.avatar && (
                <button style={{ marginLeft: 8 }} onClick={() => setProfile({ ...profile, avatar: null })}>
                  消す
                </button>
              )}
            </div>
            {profileError && <span className="dim">{profileError}</span>}
          </div>
        </div>
      </section>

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
            [true, 'あり（色と名前）'],
            [false, 'なし（自分で見抜く）'],
          ]}
          onChange={(v) => set({ showGroups: v })}
        />
        <button className="start" onClick={() => setPlaying(1)}>
          CPU と対局
        </button>
        <button className="start alt" onClick={() => setOnline(true)}>
          友達とオンライン対戦
        </button>
      </section>

      <section>
        <h2>遊び方</h2>
        <ul className="rules">
          <li>同じ組の牌 3 枚で面子、2 枚で雀頭。面子を規定数と雀頭 1 つそろえると和了。</li>
          <li>{settings.deck === 'chemistry' ? '組は「同じ性質・同じ分類の物質」。' : '組は「同じ概念の語（同義語・派生語）」。'}</li>
          <li>ツモるたびに 4 択の問題が出る。間違えると、その牌はツモ切りになる。</li>
          <li>ポン・ロンも、その牌の問題に正解しないと成立しない。</li>
          <li>対局は横画面で行う。和了すると、自分のアイコンのカットインが出る。</li>
          <li>役: 和了 1000 / ツモ 500 / 門前 1000 / 全問正解 500 / 速攻 500。</li>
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
