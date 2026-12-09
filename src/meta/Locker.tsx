import { useMemo, useState } from 'react';
import { fx } from '../fx';
import { Backdrop } from '../ui/Backdrop';
import type { SkinSlot } from './index';
import { CoinBar, StampIcon, calm } from './CoinBar';
import { buy, unlockState } from './rewards';
import { Scene, SkinPreview } from './Preview';
import { BY_ID, RARITIES, SKINS, SLOTS, SLOT_NAMES, skinVars } from './skins';
import { equip, useMetaSave } from './store';

type Filter = 'all' | 'owned';

/** スキンの着せ替えの画面 */
export function Locker({ onExit }: { onExit: () => void }) {
  const m = useMetaSave();
  const [slot, setSlot] = useState<SkinSlot>('tile');
  const [filter, setFilter] = useState<Filter>('all');
  const [sel, setSel] = useState<string>(m.equipped.tile);
  const owned = useMemo(() => new Set(m.owned), [m.owned]);

  const list = SKINS.filter((s) => s.slot === slot && (filter === 'all' || owned.has(s.id))).sort(
    (a, b) => Number(owned.has(b.id)) - Number(owned.has(a.id)) || RARITIES.indexOf(b.rarity) - RARITIES.indexOf(a.rarity),
  );
  const picked = BY_ID.get(sel);
  const shown = picked && owned.has(picked.id) ? picked : BY_ID.get(m.equipped[slot])!;
  // 見本は「今の装備 + 選んだ 1 個」
  const vars = { ...skinVars(m.equipped), ...shown.vars };
  const worn = m.equipped[shown.slot] === shown.id;
  // 持っていないものを選んだときは、手に入れ方を出す
  const locked = picked && picked.slot === slot && !owned.has(picked.id) ? picked : null;
  const lockedState = locked ? unlockState(locked.id) : null;

  const get = (id: string, el: Element) => {
    if (!buy(id)) return;
    const r = el.getBoundingClientRect();
    const rar = BY_ID.get(id)!.rarity;
    fx(`gacha${rar}`, { x: r.left + r.width / 2, y: r.top + r.height / 2, power: rar === 'SSR' ? 1 : 0.6 });
  };

  const pickSlot = (k: SkinSlot) => {
    setSlot(k);
    setSel(m.equipped[k]);
    fx('select');
  };

  return (
    <main className={`home mscreen locker ${calm() ? 'm-calm' : ''}`}>
      <Backdrop />
      <button className="quit" onClick={onExit}>
        ← 戻る
      </button>
      <header className="m-head">
        <h1 className="logo">着せ替え</h1>
        <CoinBar />
      </header>
      <nav className="m-tabs">
        {SLOTS.map((k) => (
          <button key={k} className={k === slot ? 'on' : ''} onClick={() => pickSlot(k)}>
            {SLOT_NAMES[k]}
            <small>
              {SKINS.filter((s) => s.slot === k && owned.has(s.id)).length}/{SKINS.filter((s) => s.slot === k).length}
            </small>
          </button>
        ))}
      </nav>
      <div className="m-lockerBody">
        <section className="m-show">
          <Scene vars={vars} focus={slot} />
          {locked && lockedState ? (
            <div className={`m-detail r-${locked.rarity}`}>
              <span className="m-rar">{locked.rarity}</span>
              <div>
                <b>{locked.unlock.k === 'stamp' ? locked.name : '？？？'}</b>
                <p>{lockedState.text}</p>
                <span className="m-prog">
                  <i style={{ width: `${lockedState.progress * 100}%` }} />
                </span>
              </div>
              <button className="m-equip m-get" disabled={!lockedState.can} onClick={(e) => get(locked.id, e.currentTarget)}>
                {locked.unlock.k === 'stamp' ? '交換する' : '受け取る'}
              </button>
            </div>
          ) : (
          <div className={`m-detail r-${shown.rarity}`}>
            <span className="m-rar">{shown.rarity}</span>
            <div>
              <b>{shown.name}</b>
              <p>{shown.desc}</p>
            </div>
            <button
              className={`m-equip ${worn ? 'on' : ''}`}
              disabled={worn}
              onClick={() => {
                equip(shown.id);
                fx('select');
              }}
            >
              {worn ? '装備中' : '装備する'}
            </button>
          </div>
          )}
        </section>
        <section className="m-list">
          <div className="m-filter">
            <button className={filter === 'all' ? 'on' : ''} onClick={() => setFilter('all')}>
              ぜんぶ
            </button>
            <button className={filter === 'owned' ? 'on' : ''} onClick={() => setFilter('owned')}>
              持っているもの
            </button>
          </div>
          <div className="m-items">
            {list.map((s) => {
              const has = owned.has(s.id);
              const st = has ? null : unlockState(s.id);
              return (
                <button
                  key={s.id}
                  className={`m-item r-${s.rarity} ${has ? '' : 'locked'} ${st?.can ? 'can' : ''} ${s.id === (locked ?? shown).id ? 'sel' : ''} ${m.equipped[s.slot] === s.id ? 'worn' : ''}`}
                  onClick={() => setSel(s.id)}
                  onDoubleClick={() => has && equip(s.id)}
                  aria-label={has ? s.name : `未入手の ${s.rarity}`}
                >
                  <SkinPreview skin={s} locked={!has} />
                  <span className="m-itemName">{has ? s.name : '？？？'}</span>
                  {st && (
                    <span className="m-itemCond">
                      {s.unlock.k === 'stamp' ? (
                        <>
                          <StampIcon />
                          {s.unlock.cost}
                        </>
                      ) : st.can ? (
                        '受け取れる'
                      ) : (
                        <span className="m-prog">
                          <i style={{ width: `${st.progress * 100}%` }} />
                        </span>
                      )}
                    </span>
                  )}
                  <span className="m-rar">{s.rarity}</span>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </main>
  );
}
