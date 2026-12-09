import { useState } from 'react';
import { Backdrop } from '../ui/Backdrop';
import { ACHIEVEMENTS, progress, type AchCategory } from './achievements';
import { CoinBar, CoinIcon } from './CoinBar';
import { xpNeed } from './economy';
import { SKINS } from './skins';
import { useMetaSave } from './store';

const CATS: (AchCategory | 'すべて')[] = ['すべて', '暗記', '対局', '役', '特訓', 'ログイン', '収集', '育成'];

/** 実績と記録の画面 */
export function Records({ onExit }: { onExit: () => void }) {
  const m = useMetaSave();
  const [cat, setCat] = useState<(typeof CATS)[number]>('すべて');
  const [todo, setTodo] = useState(false);
  const c = m.counters;
  const answered = c.quizOk + c.quizNg;
  const stats: [string, string][] = [
    ['正解', c.quizOk.toLocaleString()],
    ['正答率', answered ? `${Math.round((c.quizOk / answered) * 100)}%` : '—'],
    ['最高の連続正解', String(c.bestStreak)],
    ['対局', String(c.games)],
    ['1 位', String(m.ext.firsts ?? 0)],
    ['和了', String(c.wins)],
    ['最高の和了', c.bestTotal ? c.bestTotal.toLocaleString() : '—'],
    ['役満級', String(c.yakuman)],
    ['特訓', String(c.drills)],
    ['連続ログイン', `${m.loginStreak} 日`],
    ['ガチャ', `${m.ext.pulls ?? 0} 回`],
    ['スキン', `${m.owned.length} / ${SKINS.length}`],
  ];
  const done = new Set(m.achievements);
  const list = ACHIEVEMENTS.filter((a) => (cat === 'すべて' || a.cat === cat) && (!todo || !done.has(a.id)));
  const need = xpNeed(m.level);

  return (
    <main className="home mscreen records">
      <Backdrop />
      <button className="quit" onClick={onExit}>
        ← 戻る
      </button>
      <header className="m-head">
        <h1 className="logo">記録</h1>
        <CoinBar />
      </header>
      <div className="m-recTop">
        <section className="m-levelCard">
          <span className="m-bigLv">
            <small>Lv</small>
            {m.level}
          </span>
          <div>
            <div className="m-xpBig">
              <i style={{ width: `${(m.xp / need) * 100}%` }} />
            </div>
            <p>
              次のレベルまで <b>{need - m.xp}</b> 経験値
            </p>
            <p>
              <CoinIcon /> <b>{m.coins.toLocaleString()}</b> コイン ・ 累計 {(m.ext.coinsEarned ?? 0).toLocaleString()}
            </p>
            {c.bestYaku && <p className="dim">最高の手: {c.bestYaku}</p>}
          </div>
        </section>
        <section className="m-stats">
          {stats.map(([k, v]) => (
            <div key={k}>
              <small>{k}</small>
              <b>{v}</b>
            </div>
          ))}
        </section>
      </div>
      <section className="m-achs">
        <h2>
          実績 {done.size} / {ACHIEVEMENTS.length}
        </h2>
        <div className="m-filter">
          {CATS.map((k) => (
            <button key={k} className={k === cat ? 'on' : ''} onClick={() => setCat(k)}>
              {k}
            </button>
          ))}
          <button className={todo ? 'on' : ''} onClick={() => setTodo(!todo)}>
            未達成だけ
          </button>
        </div>
        <ul className="m-achList">
          {list.map((a) => {
            const ok = done.has(a.id);
            const p = progress(a, m);
            return (
              <li key={a.id} className={ok ? 'done' : ''}>
                <span className="m-medal">{ok ? '★' : ''}</span>
                <div>
                  <b>{a.name}</b>
                  <small>{a.desc}</small>
                  {!ok && (
                    <span className="m-prog">
                      <i style={{ width: `${p * 100}%` }} />
                      <em>
                        {Math.min(a.value(m), a.goal).toLocaleString()} / {a.goal.toLocaleString()}
                      </em>
                    </span>
                  )}
                </div>
                <span className="m-achCoin">
                  <CoinIcon />
                  {a.coins}
                </span>
              </li>
            );
          })}
        </ul>
      </section>
    </main>
  );
}
