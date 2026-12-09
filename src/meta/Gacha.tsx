// ごほうびの画面（export 名は昔のガチャのまま）。
// 復習の箱を開ける・スタンプでスキンを交換する・覚え具合の条件でスキンを受け取る。確率は使わない。
import { useEffect, useMemo, useState } from 'react';
import { fx, fxCharge } from '../fx';
import { Backdrop } from '../ui/Backdrop';
import type { Rarity, SkinSlot } from './index';
import { CoinBar, StampIcon, calm } from './CoinBar';
import { REVIEWS_PER_CHEST } from './economy';
import { SkinPreview } from './Preview';
import { buy, chestState, claimable, openChest, unlockState, type ChestResult } from './rewards';
import { BY_ID, RARITIES, SKINS, SLOTS, SLOT_NAMES, type SkinDef } from './skins';
import { equip, useMetaSave } from './store';

type Step = 'drop' | 'charge' | 'promo' | 'open';
type Reveal = { rarity: Rarity; step: Step; promo: boolean } & ({ kind: 'chest'; chest: ChestResult } | { kind: 'skin'; skin: SkinDef });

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

function SkinCard({ skin, isNew = true }: { skin: SkinDef; isNew?: boolean }) {
  const m = useMetaSave();
  const worn = m.equipped[skin.slot] === skin.id;
  return (
    <div className={`m-card r-${skin.rarity}`}>
      <div className="m-cardHead">
        <span className="m-rar">{skin.rarity}</span>
        <span className="m-slot">{SLOT_NAMES[skin.slot]}</span>
        {isNew && <span className="m-new">NEW</span>}
      </div>
      <SkinPreview skin={skin} />
      <b className="m-cardName">{skin.name}</b>
      <p className="m-cardDesc">{skin.desc}</p>
      <button className={`m-equip ${worn ? 'on' : ''}`} disabled={worn} onClick={(e) => (e.stopPropagation(), equip(skin.id), fx('select'))}>
        {worn ? '装備中' : '装備する'}
      </button>
    </div>
  );
}

/** 箱の中身: スタンプの数を大きく、スキンがあれば札も */
function ChestCard({ chest }: { chest: ChestResult }) {
  return (
    <div className="m-chestOut">
      <div className="m-stampBig">
        <StampIcon />
        <b>+{chest.stamps}</b>
        <small>定着スタンプ</small>
      </div>
      {chest.skin && <SkinCard skin={chest.skin} />}
    </div>
  );
}

type ShopFilter = 'can' | 'todo' | 'owned';
const SHOP_FILTERS: [ShopFilter, string][] = [
  ['can', '交換できる'],
  ['todo', 'まだ'],
  ['owned', '所持'],
];

/** 交換所: N / R をスタンプで */
function Shop({ onGet }: { onGet: (id: string) => void }) {
  const m = useMetaSave();
  const [slot, setSlot] = useState<SkinSlot | 'all'>('all');
  const [filter, setFilter] = useState<ShopFilter>('can');
  const owned = new Set(m.owned);
  const list = SKINS.filter((s) => s.unlock.k === 'stamp' && (slot === 'all' || s.slot === slot))
    .map((s) => ({ s, st: unlockState(s.id) }))
    .filter(({ s, st }) => (filter === 'owned' ? owned.has(s.id) : filter === 'can' ? st.can : !owned.has(s.id) && !st.can))
    .sort((a, b) => (a.s.unlock.k === 'stamp' && b.s.unlock.k === 'stamp' ? a.s.unlock.cost - b.s.unlock.cost : 0));
  return (
    <div className="m-shop">
      <div className="m-filter">
        <button className={slot === 'all' ? 'on' : ''} onClick={() => setSlot('all')}>
          ぜんぶ
        </button>
        {SLOTS.map((k) => (
          <button key={k} className={slot === k ? 'on' : ''} onClick={() => setSlot(k)}>
            {SLOT_NAMES[k]}
          </button>
        ))}
      </div>
      <div className="m-filter m-sub">
        {SHOP_FILTERS.map(([k, label]) => (
          <button key={k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>
            {label}
          </button>
        ))}
      </div>
      <div className="m-items m-shopItems">
        {list.map(({ s, st }) => (
          <div key={s.id} className={`m-item r-${s.rarity} ${st.owned ? 'have' : ''}`}>
            <SkinPreview skin={s} />
            <span className="m-itemName">
              <small>{SLOT_NAMES[s.slot]}</small> {s.name}
            </span>
            <span className="m-rar">{s.rarity}</span>
            {st.owned ? (
              <span className="m-itemCond">持っている</span>
            ) : (
              <button className="m-buy" disabled={!st.can} onClick={() => onGet(s.id)}>
                <StampIcon />
                {s.unlock.k === 'stamp' ? s.unlock.cost : 0} で交換
              </button>
            )}
          </div>
        ))}
        {!list.length && <p className="m-empty">{filter === 'can' ? 'いま交換できるものは無い。復習で段階を上げてスタンプを集めよう。' : 'ここには何も無い。'}</p>}
      </div>
    </div>
  );
}

/** 条件つき: SR（覚え具合）と SSR（長い間隔の再テスト） */
function Goals({ onGet }: { onGet: (id: string) => void }) {
  useMetaSave(); // 交換や受け取りのたびに描き直す
  const [showOwned, setShowOwned] = useState(false);
  const rows = SKINS.filter((s) => s.unlock.k === 'cond' || s.unlock.k === 'retest')
    .map((s) => ({ s, st: unlockState(s.id) }))
    .filter(({ st }) => showOwned || !st.owned)
    .sort((a, b) => Number(a.st.owned) - Number(b.st.owned) || Number(b.st.can) - Number(a.st.can) || b.st.progress - a.st.progress);
  return (
    <div className="m-goals">
      <div className="m-filter m-sub">
        <button className={!showOwned ? 'on' : ''} onClick={() => setShowOwned(false)}>
          まだ
        </button>
        <button className={showOwned ? 'on' : ''} onClick={() => setShowOwned(true)}>
          受け取ったものも
        </button>
      </div>
      <ul className="m-goalList">
        {rows.map(({ s, st }) => (
          <li key={s.id} className={`r-${s.rarity} ${st.can ? 'can' : ''} ${st.owned ? 'have' : ''}`}>
            <SkinPreview skin={s} />
            <div>
              <span className="m-goalHead">
                <span className="m-rar">{s.rarity}</span>
                <b>{s.name}</b>
                <small>{SLOT_NAMES[s.slot]}</small>
              </span>
              <small className="m-goalText">{st.text}</small>
              <span className="m-prog">
                <i style={{ width: `${st.progress * 100}%` }} />
              </span>
            </div>
            {st.owned ? (
              <span className="m-itemCond">受け取り済み</span>
            ) : (
              <button className="m-buy m-claim" disabled={!st.can} onClick={() => onGet(s.id)}>
                受け取る
              </button>
            )}
          </li>
        ))}
        {!rows.length && <p className="m-empty">全部受け取った。</p>}
      </ul>
    </div>
  );
}

/** ごほうびの画面 */
export function Gacha({ onExit }: { onExit: () => void }) {
  const m = useMetaSave();
  const [tab, setTab] = useState<'shop' | 'goals'>(() => (claimable().length ? 'goals' : 'shop'));
  const [rv, setRv] = useState<Reveal | null>(null);
  const chest = chestState();
  // m が変わるたびに数え直す（progress の出どころは study 側なので毎回読む）
  const ready = useMemo(() => claimable(), [m]);

  // 降ってくる → 溜め →（昇格）→ 開く、を時間で進める
  useEffect(() => {
    if (!rv) return;
    const k = calm() ? 0.4 : 1;
    const go = (step: Step) => setRv({ ...rv, step });
    let t = 0;
    if (rv.step === 'drop') t = window.setTimeout(() => go('charge'), 650 * k);
    else if (rv.step === 'charge') {
      const ms = (rv.promo ? CHARGE.R : CHARGE[rv.rarity]) * k;
      fxCharge(ms / 1000);
      t = window.setTimeout(() => go(rv.promo ? 'promo' : 'open'), ms);
    } else if (rv.step === 'promo') {
      fx('gachaSR', { power: 0.5 });
      t = window.setTimeout(() => go('open'), 1100 * k);
    } else if (rv.step === 'open') fx(`gacha${rv.rarity}`, { power: rv.rarity === 'SSR' ? 1 : 0.7 });
    return () => clearTimeout(t);
    // rv.step が変わったときだけ進める
  }, [rv?.step, rv?.kind]);

  const open = () => {
    const res = openChest();
    if (!res) return fx('wrong', { power: 0.3 });
    fx('select');
    const rarity: Rarity = res.skin ? 'R' : res.stamps >= 5 ? 'R' : 'N';
    setRv({ kind: 'chest', chest: res, rarity, step: 'drop', promo: false });
  };

  const get = (id: string) => {
    const skin = BY_ID.get(id);
    if (!skin || !buy(id)) return fx('wrong', { power: 0.3 });
    if (skin.unlock.k === 'stamp') {
      // 交換は軽く: 舞台は出さずに粒だけ
      fx(`gacha${skin.rarity}`, { power: 0.5 });
      return;
    }
    fx('select');
    setRv({ kind: 'skin', skin, rarity: skin.rarity, step: 'drop', promo: skin.rarity === 'SSR' });
  };

  const advance = () => {
    if (!rv) return;
    if (rv.step !== 'open') return setRv({ ...rv, step: 'open' });
    setRv(null);
  };

  const shown: Rarity = rv ? (rv.step === 'drop' ? 'N' : rv.step === 'charge' && rv.promo ? 'R' : rv.rarity) : 'N';
  const toNextDone = REVIEWS_PER_CHEST - chest.toNext;

  return (
    <main className={`home mscreen gacha ${calm() ? 'm-calm' : ''}`}>
      <Backdrop />
      <button className="quit" onClick={onExit}>
        ← 戻る
      </button>
      <header className="m-head">
        <h1 className="logo">ごほうび</h1>
        <CoinBar />
      </header>

      <div className="m-gachaBody">
        <section className="m-machine">
          <h2 className="m-secTitle">復習の箱</h2>
          <div className="m-pad">
            <Pod rarity="N" step="idle" />
            <div className="m-padBase" />
            {chest.ready > 0 && <span className="m-chestN">{chest.ready}</span>}
          </div>
          <div className="m-pity">
            <span>
              次の箱まで 復習あと <b>{chest.toNext}</b> 回
            </span>
            <i>
              <i style={{ width: `${(toNextDone / REVIEWS_PER_CHEST) * 100}%` }} />
            </i>
          </div>
          <button className="m-pull ten" onClick={open} disabled={chest.ready <= 0 || !!rv}>
            <span>{chest.ready > 0 ? '箱を開ける' : '箱はまだ無い'}</span>
            <small>開けられる箱 {chest.ready} 個</small>
          </button>
          <p className="m-own">期限の来た牌を {REVIEWS_PER_CHEST} 回復習するごとに箱が 1 つたまる。中身は決まった順番で、スタンプ 2〜5 個、ときどきスキン。</p>
        </section>
        <section className="m-panel">
          <div className="m-stampInfo">
            <span className="m-stampBig small">
              <StampIcon />
              <b>{(m.stamps ?? 0).toLocaleString()}</b>
            </span>
            <p>
              定着スタンプは、期限の来た牌か新しい牌に正解して<b>段階が上がったとき</b>だけ増える（段階 3 まで 1 個、4 で 2 個、5 で 3 個）。単語道場の成果と箱でも増える。
            </p>
          </div>
          <nav className="m-tabs">
            <button className={tab === 'shop' ? 'on' : ''} onClick={() => setTab('shop')}>
              交換所 <small>N・R</small>
            </button>
            <button className={tab === 'goals' ? 'on' : ''} onClick={() => setTab('goals')}>
              条件つき <small>SR・SSR</small>
              {ready.length > 0 && <em className="m-badge">{ready.length}</em>}
            </button>
          </nav>
          {tab === 'shop' ? <Shop onGet={get} /> : <Goals onGet={get} />}
          <div className="m-rates">
            {RARITIES.map((r) => (
              <span key={r} className={`m-rar r-${r}`}>
                {r} {SKINS.filter((s) => s.rarity === r && m.owned.includes(s.id)).length}/{SKINS.filter((s) => s.rarity === r).length}
              </span>
            ))}
          </div>
        </section>
      </div>

      {rv && (
        <div className={`m-stage r-${shown} s-${rv.step} ${calm() ? 'm-calm' : ''}`} onClick={advance}>
          <div className="m-rays" />
          {rv.step === 'promo' && <div className="m-promo">昇格!</div>}
          {rv.step !== 'open' ? (
            <Pod rarity={shown} step={rv.step} />
          ) : (
            <div className="m-opened">
              {rv.kind === 'chest' ? <ChestCard chest={rv.chest} /> : <SkinCard skin={rv.skin} />}
              <div className="m-after">
                <button className="go" onClick={(e) => (e.stopPropagation(), setRv(null))}>
                  閉じる
                </button>
              </div>
            </div>
          )}
          {rv.step !== 'open' && <p className="m-tap">タップで開ける</p>}
        </div>
      )}
    </main>
  );
}
