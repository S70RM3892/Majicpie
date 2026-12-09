import { useEffect, useState } from 'react';
import { fx } from '../fx';
import { Backdrop } from '../ui/Backdrop';
import type { Rarity } from './index';
import { CoinBar, CoinIcon, calm } from './CoinBar';
import { announce } from './economy';
import { PITY, POOL, PRICE1, PRICE10, PROMO_RATE, RATES, REFUND, NEW_WEIGHT, pull, type PullBatch, type PullResult } from './gacha';
import { SkinPreview } from './Preview';
import { RARITIES, SKINS, SLOT_NAMES } from './skins';
import { equip, useMetaSave } from './store';

type Step = 'drop' | 'charge' | 'promo' | 'open';
type Phase = { k: 'idle' } | { k: 'reveal'; batch: PullBatch; i: number; step: Step } | { k: 'summary'; batch: PullBatch };

const CHARGE: Record<Rarity, number> = { N: 550, R: 750, SR: 1150, SSR: 1800 };

/** 探査ポッド。上半分の色がレア度（昇格演出では途中で変わる） */
function Pod({ rarity, step }: { rarity: Rarity; step: Step | 'idle' }) {
  return (
    <div className={`m-pod r-${rarity} s-${step}`}>
      <svg viewBox="0 0 120 150" aria-hidden>
        <g className="m-podTop">
          <path d="M14 74 A46 46 0 0 1 106 74 Z" className="m-podShell" />
          <rect x="14" y="66" width="92" height="14" className="m-podShell2" />
          <circle cx="60" cy="50" r="17" className="m-podWin" />
          <circle cx="54" cy="45" r="5" fill="#fff" />
          <rect x="54" y="12" width="12" height="14" rx="4" className="m-podLamp" />
        </g>
        <g className="m-podBot">
          <path d="M14 82 H106 A46 46 0 0 1 14 82 Z" fill="#f7f2e6" />
          <path d="M28 116 H92 A46 46 0 0 1 28 116 Z" fill="#e7dfcd" />
          <rect x="22" y="80" width="76" height="8" rx="4" fill="#27304d" />
          <polygon points="18,104 4,138 30,128" className="m-podFin" />
          <polygon points="102,104 116,138 90,128" className="m-podFin" />
        </g>
      </svg>
    </div>
  );
}

function ResultCard({ r, small }: { r: PullResult; small?: boolean }) {
  const m = useMetaSave();
  const worn = m.equipped[r.skin.slot] === r.skin.id;
  return (
    <div className={`m-card r-${r.skin.rarity} ${small ? 'small' : ''}`}>
      <div className="m-cardHead">
        <span className="m-rar">{r.skin.rarity}</span>
        <span className="m-slot">{SLOT_NAMES[r.skin.slot]}</span>
        {r.isNew ? <span className="m-new">NEW</span> : <span className="m-dup">かぶり +{r.refund}</span>}
      </div>
      <SkinPreview skin={r.skin} />
      <b className="m-cardName">{r.skin.name}</b>
      {!small && <p className="m-cardDesc">{r.skin.desc}</p>}
      <button className={`m-equip ${worn ? 'on' : ''}`} disabled={worn} onClick={(e) => (e.stopPropagation(), equip(r.skin.id))}>
        {worn ? '装備中' : '装備する'}
      </button>
    </div>
  );
}

function Odds({ onClose }: { onClose: () => void }) {
  return (
    <div className="m-modalBack" onClick={onClose}>
      <div className="modal m-odds" onClick={(e) => e.stopPropagation()}>
        <h2>提供割合</h2>
        <table>
          <thead>
            <tr>
              <th>レア度</th>
              <th>確率</th>
              <th>種類</th>
              <th>かぶり</th>
            </tr>
          </thead>
          <tbody>
            {RARITIES.map((r) => (
              <tr key={r}>
                <td>
                  <span className={`m-rar r-${r}`}>{r}</span>
                </td>
                <td>{(RATES[r] * 100).toFixed(0)}%</td>
                <td>{POOL.filter((s) => s.rarity === r).length}</td>
                <td>
                  <CoinIcon />+{REFUND[r]}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <ul className="rules">
          <li>1 回 {PRICE1} コイン、10 連 {PRICE10} コイン（10 連は R 以上が 1 個確定）。</li>
          <li>天井: {PITY} 回までに SSR が出なければ、{PITY} 回目は SSR 確定。SSR が出ると数え直し。</li>
          <li>同じレア度の中では、まだ持っていないスキンが {NEW_WEIGHT} 倍出やすい。</li>
          <li>SSR のとき {Math.round(PROMO_RATE * 100)}% で、R の色から昇格する演出が入る（確率は変わらない）。</li>
          <li>コインは問題の正解・連続正解・特訓・和了・順位・ログインでもらえる。</li>
        </ul>
        <button className="go" onClick={onClose}>
          閉じる
        </button>
      </div>
    </div>
  );
}

/** ガチャの画面 */
export function Gacha({ onExit }: { onExit: () => void }) {
  const m = useMetaSave();
  const [phase, setPhase] = useState<Phase>({ k: 'idle' });
  const [odds, setOdds] = useState(false);
  const [short, setShort] = useState('');

  const cur = phase.k === 'reveal' ? phase.batch.results[phase.i] : null;
  const step = phase.k === 'reveal' ? phase.step : null;

  // 降ってくる → 溜め →（昇格）→ 開く、を時間で進める
  useEffect(() => {
    if (phase.k !== 'reveal' || !cur) return;
    const k = calm() ? 0.4 : 1;
    const go = (s: Step) => setPhase({ ...phase, step: s });
    let t = 0;
    if (phase.step === 'drop') t = window.setTimeout(() => go('charge'), 650 * k);
    else if (phase.step === 'charge') t = window.setTimeout(() => go(cur.fake ? 'promo' : 'open'), (cur.fake ? CHARGE.R : CHARGE[cur.skin.rarity]) * k);
    else if (phase.step === 'promo') {
      fx('gachaSR', { power: 0.5 });
      t = window.setTimeout(() => go('open'), 1100 * k);
    } else if (phase.step === 'open') fx(`gacha${cur.skin.rarity}`, { power: cur.skin.rarity === 'SSR' ? 1 : 0.7 });
    return () => clearTimeout(t);
  }, [phase, cur]);

  const finish = (batch: PullBatch) => {
    setPhase(batch.results.length > 1 ? { k: 'summary', batch } : { k: 'idle' });
    if (batch.achievements.length) announce(batch.achievements, true);
  };

  const start = (n: 1 | 10) => {
    const batch = pull(n);
    if (!batch) {
      setShort(`コインが ${(n === 10 ? PRICE10 : PRICE1) - m.coins} 足りない。問題に正解したり特訓したりして集めよう。`);
      fx('wrong', { power: 0.3 });
      return;
    }
    setShort('');
    fx('select');
    setPhase({ k: 'reveal', batch, i: 0, step: 'drop' });
  };

  const advance = () => {
    if (phase.k !== 'reveal') return;
    if (phase.step !== 'open') return setPhase({ ...phase, step: 'open' });
    if (phase.i + 1 < phase.batch.results.length) setPhase({ ...phase, i: phase.i + 1, step: 'drop' });
    else finish(phase.batch);
  };

  const left = PITY - m.pity;
  const shownRarity: Rarity = cur ? (step === 'charge' && cur.fake ? cur.fake : step === 'drop' ? 'N' : cur.skin.rarity) : 'N';

  return (
    <main className="home mscreen gacha">
      <Backdrop />
      <button className="quit" onClick={onExit}>
        ← 戻る
      </button>
      <header className="m-head">
        <h1 className="logo">探査ポッド ガチャ</h1>
        <CoinBar />
      </header>

      <div className="m-gachaBody">
        <section className="m-machine">
          <div className="m-pad">
            <Pod rarity="SSR" step="idle" />
            <div className="m-padBase" />
          </div>
          <p className="m-own">
            スキン所持 <b>{m.owned.length}</b> / {SKINS.length}
          </p>
        </section>
        <section className="m-panel">
          <div className="m-pity">
            <span>
              SSR 確定まで あと <b>{left}</b> 回
            </span>
            <i>
              <i style={{ width: `${(m.pity / PITY) * 100}%` }} />
            </i>
          </div>
          <div className="m-buttons">
            <button className="m-pull one" onClick={() => start(1)} disabled={phase.k !== 'idle'}>
              <span>1 回</span>
              <small>
                <CoinIcon />
                {PRICE1}
              </small>
            </button>
            <button className="m-pull ten" onClick={() => start(10)} disabled={phase.k !== 'idle'}>
              <span>10 連</span>
              <small>
                <CoinIcon />
                {PRICE10}・R 以上 1 個確定
              </small>
            </button>
          </div>
          <p className="error">{short}</p>
          <div className="m-rates">
            {RARITIES.map((r) => (
              <span key={r} className={`m-rar r-${r}`}>
                {r} {(RATES[r] * 100).toFixed(0)}%
              </span>
            ))}
            <button className="m-oddsBtn" onClick={() => setOdds(true)}>
              提供割合
            </button>
          </div>
          <div className="m-lineup">
            <small>SSR ラインナップ</small>
            <div>
              {POOL.filter((s) => s.rarity === 'SSR').map((s) => (
                <SkinPreview key={s.id} skin={s} />
              ))}
            </div>
          </div>
        </section>
      </div>

      {phase.k === 'reveal' && cur && step && (
        <div className={`m-stage r-${shownRarity} s-${step} ${calm() ? 'm-calm' : ''}`} onClick={advance}>
          <div className="m-rays" />
          {step === 'promo' && <div className="m-promo">昇格!</div>}
          <div className="m-stageTop">
            {phase.batch.results.length > 1 && (
              <span className="m-count">
                {phase.i + 1} / {phase.batch.results.length}
              </span>
            )}
            {phase.batch.results.length > 1 && (
              <button className="m-skip" onClick={(e) => (e.stopPropagation(), finish(phase.batch))}>
                まとめて開ける ≫
              </button>
            )}
          </div>
          {step !== 'open' ? (
            <Pod key={phase.i} rarity={shownRarity} step={step} />
          ) : (
            <div className="m-opened" key={`o${phase.i}`}>
              <ResultCard r={cur} />
              <div className="m-after">
                {phase.batch.results.length === 1 ? (
                  <>
                    <button className="pass" onClick={(e) => (e.stopPropagation(), finish(phase.batch))}>
                      閉じる
                    </button>
                    <button className="go" disabled={m.coins < PRICE1} onClick={(e) => (e.stopPropagation(), finish(phase.batch), start(1))}>
                      もう 1 回
                    </button>
                  </>
                ) : (
                  <button className="go" onClick={(e) => (e.stopPropagation(), advance())}>
                    {phase.i + 1 < phase.batch.results.length ? '次へ' : '結果を見る'}
                  </button>
                )}
              </div>
            </div>
          )}
          {step !== 'open' && <p className="m-tap">タップで開ける</p>}
        </div>
      )}

      {phase.k === 'summary' && (
        <div className="m-stage m-summary r-N">
          <div className="m-stageTop">
            <b className="m-sumTitle">10 連の結果</b>
            <span className="m-sumNew">NEW {phase.batch.results.filter((r) => r.isNew).length} 個</span>
          </div>
          <div className="m-grid">
            {phase.batch.results.map((r, i) => (
              <ResultCard key={i} r={r} small />
            ))}
          </div>
          <div className="m-after">
            <button className="pass" onClick={() => setPhase({ k: 'idle' })}>
              閉じる
            </button>
            <button className="go" disabled={m.coins < PRICE10} onClick={() => start(10)}>
              もう 10 連
            </button>
          </div>
        </div>
      )}

      {odds && <Odds onClose={() => setOdds(false)} />}
    </main>
  );
}
