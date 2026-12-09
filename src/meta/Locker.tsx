import { useMemo, useState } from 'react';
import { fx } from '../fx';
import { Backdrop } from '../ui/Backdrop';
import type { SkinSlot } from './index';
import { CoinBar, calm } from './CoinBar';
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
              return (
                <button
                  key={s.id}
                  className={`m-item r-${s.rarity} ${has ? '' : 'locked'} ${s.id === shown.id ? 'sel' : ''} ${m.equipped[s.slot] === s.id ? 'worn' : ''}`}
                  onClick={() => has && setSel(s.id)}
                  onDoubleClick={() => has && equip(s.id)}
                  aria-label={has ? s.name : `未入手の ${s.rarity}`}
                >
                  <SkinPreview skin={s} locked={!has} />
                  <span className="m-itemName">{has ? s.name : '？？？'}</span>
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
