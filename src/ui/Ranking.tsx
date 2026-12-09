import { useEffect, useState } from 'react';
import { useMeta } from '../meta';
import { currentAccount, fetchProfiles, type Account } from '../online/client';
import { BOARDS, fetchRank, pushRank, type BoardKey, type RankRow } from '../online/ranking';
import { Avatar } from './Avatar';
import { Backdrop } from './Backdrop';

/** 順位表。通信対戦のアカウントでログインしている人どうしで比べる。 */
export function Ranking({ onExit, onLogin }: { onExit: () => void; onLogin: () => void }) {
  const meta = useMeta();
  const [account, setAccount] = useState<Account | null | undefined>(undefined);
  const [board, setBoard] = useState<BoardKey>('quiz_ok');
  const [rows, setRows] = useState<RankRow[] | null>(null);
  const [avatars, setAvatars] = useState<Record<string, string | null>>({});
  const [error, setError] = useState('');

  useEffect(() => {
    currentAccount()
      .then(setAccount)
      .catch(() => setAccount(null));
  }, []);

  useEffect(() => {
    if (!account) return;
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
  }, [account, board]);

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
    </main>
  );
}
