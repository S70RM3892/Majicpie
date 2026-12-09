import { useEffect, useState } from 'react';
import { useMeta } from '../meta';
import { currentAccount, fetchProfiles, type Account } from '../online/client';
import { BOARDS, fetchRank, pushRank, type BoardKey, type RankRow } from '../online/ranking';
import { fetchDojoWeekly, fetchWeekly, flushWeekly, weekDays, weekStart, WEEKLY_BOARDS, type DojoRow, type WeeklyBoard, type WeeklyRow } from '../online/weekly';
import { Avatar } from './Avatar';
import { Backdrop } from './Backdrop';
import './online.css';

type Tab = 'all' | 'week' | 'dojo';
const TABS: { key: Tab; label: string }[] = [
  { key: 'all', label: '全体' },
  { key: 'week', label: '今週' },
  { key: 'dojo', label: '単語道場' },
];

/** 順位表。通信対戦のアカウントでログインしている人どうしで比べる。 */
export function Ranking({ onExit, onLogin }: { onExit: () => void; onLogin: () => void }) {
  const meta = useMeta();
  const [account, setAccount] = useState<Account | null | undefined>(undefined);
  const [board, setBoard] = useState<BoardKey>('quiz_ok');
  const [rows, setRows] = useState<RankRow[] | null>(null);
  const [avatars, setAvatars] = useState<Record<string, string | null>>({});
  const [error, setError] = useState('');
  const [tab, setTab] = useState<Tab>('all');

  useEffect(() => {
    currentAccount()
      .then(setAccount)
      .catch(() => setAccount(null));
  }, []);

  useEffect(() => {
    if (!account || tab !== 'all') return;
    let alive = true;
    setRows(null);
    setError('');
    // 先に自分の記録を送ってから読む（自分の最新の数字が表に出る）
    pushRank(account.id, account.name)
      .catch(() => undefined)
      .then(() => fetchRank(board))
      .then(async (r) => {
        if (!alive) return;
        setRows(r);
        const p = await fetchProfiles(r.map((x) => x.user_id)).catch(() => ({}) as Record<string, { avatar: string | null }>);
        if (alive) setAvatars(Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v.avatar])));
      })
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [account, board, tab]);

  const def = BOARDS.find((b) => b.key === board)!;
  const c = meta.counters;
  const mine = { quiz_ok: c.quizOk, best_streak: c.bestStreak, best_total: c.bestTotal, wins: c.wins, level: meta.level, drills: c.drills }[board];

  return (
    <main className="home rank">
      <Backdrop />
      <button className="quit" onClick={onExit}>
        ← 戻る
      </button>
      <h1 className="logo">ランキング</h1>
      <div className="rankTabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.key} role="tab" aria-selected={tab === t.key} className={tab === t.key ? 'on' : ''} onClick={() => setTab(t.key)}>
            {t.label}
          </button>
        ))}
      </div>
      {tab !== 'all' ? (
        <Weekly tab={tab} account={account} avatars={avatars} setAvatars={setAvatars} onLogin={onLogin} />
      ) : (
      <section>
        <h2>種目</h2>
        <div className="choice">
          {BOARDS.map((b) => (
            <button key={b.key} className={b.key === board ? 'on' : ''} onClick={() => setBoard(b.key)}>
              {b.label}
            </button>
          ))}
        </div>
        <p className="mineLine">
          自分の記録: <b>{mine.toLocaleString()}</b> {def.unit}
          {board === 'best_total' && c.bestYaku && <span className="dim">（{c.bestYaku}）</span>}
        </p>
        {account === undefined ? (
          <p className="dim">確認中…</p>
        ) : account === null ? (
          <>
            <p>順位表は、通信対戦のアカウントでログインすると見られる。記録はこの端末のものがそのまま載る。</p>
            <button className="start alt" onClick={onLogin}>
              ログイン / 登録する
            </button>
          </>
        ) : error ? (
          <p className="error">{error}</p>
        ) : rows === null ? (
          <p className="dim">読み込み中…</p>
        ) : (
          <ol className="rankList">
            {rows.map((r, i) => (
              <li key={r.user_id} className={`${i < 3 ? `top t${i + 1}` : ''} ${r.user_id === account.id ? 'me' : ''}`}>
                <i>{i + 1}</i>
                <Avatar src={avatars[r.user_id]} name={r.name} />
                <span className="who">
                  {r.name}
                  <small>Lv.{r.level}</small>
                </span>
                <b>
                  {r[board].toLocaleString()}
                  <small>{def.unit}</small>
                </b>
                {board === 'best_total' && r.best_yaku && <em>{r.best_yaku}</em>}
              </li>
            ))}
            {rows.length === 0 && <li className="dim">まだ誰もいない</li>}
          </ol>
        )}
        <p className="dim">記録は各自の端末の自己申告。友達どうしで比べるためのもの。</p>
      </section>
      )}
    </main>
  );
}

function weekLabel(week: string): string {
  const d = weekDays(week);
  const md = (x: string) => `${Number(x.slice(5, 7))}/${Number(x.slice(8, 10))}`;
  return `${md(d[0])}（月）〜 ${md(d[6])}（日）`;
}

/** 今週（月曜始まり・日本時間）の順位。Majicpie の週間リーグと、単語道場の復習の正解数（読むだけ）。 */
function Weekly({
  tab,
  account,
  avatars,
  setAvatars,
  onLogin,
}: {
  tab: 'week' | 'dojo';
  account: Account | null | undefined;
  avatars: Record<string, string | null>;
  setAvatars: (a: Record<string, string | null>) => void;
  onLogin: () => void;
}) {
  const [board, setBoard] = useState<WeeklyBoard>('stage_ups');
  const [rows, setRows] = useState<WeeklyRow[] | DojoRow[] | null>(null);
  const [error, setError] = useState('');
  const week = weekStart();

  useEffect(() => {
    if (!account) return;
    let alive = true;
    setRows(null);
    setError('');
    const load =
      tab === 'dojo'
        ? fetchDojoWeekly(week)
        : flushWeekly(account.id, account.name)
            .catch(() => undefined)
            .then(() => fetchWeekly(week, board));
    load
      .then(async (r) => {
        if (!alive) return;
        setRows(r);
        const p = await fetchProfiles(r.map((x) => x.user_id)).catch(() => ({}) as Record<string, { avatar: string | null }>);
        if (alive) setAvatars(Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v.avatar])));
      })
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [account, tab, board, week]);

  const def = WEEKLY_BOARDS.find((b) => b.key === board) ?? WEEKLY_BOARDS[0];
  const value = (r: WeeklyRow | DojoRow) => ('review_correct' in r ? r.review_correct : r[board]);
  const unit = tab === 'dojo' ? '語' : def.unit;

  return (
    <section>
      <h2>{tab === 'dojo' ? '単語道場: 今週の復習の正解' : '今週のリーグ'}</h2>
      <p className="dim">{weekLabel(week)}。月曜の 0 時（日本時間）に新しい週になる。</p>
      {tab === 'week' && (
        <div className="choice">
          {WEEKLY_BOARDS.map((b) => (
            <button key={b.key} className={b.key === board ? 'on' : ''} onClick={() => setBoard(b.key)}>
              {b.label}
            </button>
          ))}
        </div>
      )}
      {account === undefined ? (
        <p className="dim">確認中…</p>
      ) : account === null ? (
        <>
          <p>順位表は、通信対戦のアカウントでログインすると見られる。</p>
          <button className="start alt" onClick={onLogin}>
            ログイン / 登録する
          </button>
        </>
      ) : error ? (
        <p className="error">{error}</p>
      ) : rows === null ? (
        <p className="dim">読み込み中…</p>
      ) : (
        <ol className="rankList">
          {rows.map((r, i) => (
            <li key={r.user_id} className={`${i < 3 ? `top t${i + 1}` : ''} ${r.user_id === account.id ? 'me' : ''}`}>
              <i>{i + 1}</i>
              <Avatar src={avatars[r.user_id]} name={r.name} />
              <span className="who">{r.name}</span>
              <b>
                {value(r).toLocaleString()}
                <small>{unit}</small>
              </b>
            </li>
          ))}
          {rows.length === 0 && <li className="dim">今週はまだ誰もいない</li>}
        </ol>
      )}
      <p className="dim">
        {tab === 'dojo'
          ? '単語道場（Kioxia）の記録をそのまま読んで並べる（ここからは書き換えない）。'
          : '段階上げは、期限の来た牌に正解して定着の段階が上がった回数。記録は各自の端末の自己申告。'}
      </p>
    </section>
  );
}
