import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { getPrefs } from '../settings';
import { toastStore, xpNeed, type Toast } from './economy';
import { useMetaSave } from './store';

export function calm(): boolean {
  return getPrefs().fx === 'low' || (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches);
}

/** 数字が変わったら、前の値から数え上げて見せる */
export function useCountUp(target: number, ms = 700): number {
  const [shown, setShown] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    const start = from.current;
    if (start === target || calm()) {
      from.current = target;
      setShown(target);
      return;
    }
    const t0 = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / ms);
      const v = Math.round(start + (target - start) * (1 - (1 - k) ** 3));
      from.current = v;
      setShown(v);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return shown;
}

/** 昔のコインの印。第 3 版ではスタンプの印を出す */
export function CoinIcon() {
  return <StampIcon />;
}

/** 定着スタンプの印（丸い判子に短い線 2 本） */
export function StampIcon() {
  return (
    <i className="m-stamp" aria-hidden>
      <i />
    </i>
  );
}

/** ホーム上部の小さな表示（レベル・経験値・スタンプ） */
export function CoinBar() {
  const m = useMetaSave();
  const stamps = useCountUp(m.stamps ?? 0);
  const need = xpNeed(m.level);
  const [bump, setBump] = useState(0);
  const last = useRef(m.stamps ?? 0);
  useEffect(() => {
    if ((m.stamps ?? 0) > last.current) setBump((b) => b + 1);
    last.current = m.stamps ?? 0;
  }, [m.stamps]);
  return (
    <div className="m-coinbar" title={`経験値 ${m.xp} / ${need}`}>
      <span className="m-lv">
        <small>Lv</small>
        <b>{m.level}</b>
      </span>
      <span className="m-xp" aria-label={`次のレベルまで ${need - m.xp}`}>
        <i style={{ width: `${Math.min(100, (m.xp / need) * 100)}%` }} />
      </span>
      <span className="m-coins" key={bump} data-bump={bump > 0 || undefined} title="定着スタンプ">
        <StampIcon />
        <b>{stamps.toLocaleString()}</b>
      </span>
    </div>
  );
}

const TOAST_LABEL: Record<Toast['kind'], string> = { achievement: '実績', level: 'レベルアップ', daily: 'ログイン', stamp: 'スタンプ', chest: '箱' };

/** 実績・レベル・ログインの知らせ。App の一番外側に 1 つ置く */
export function MetaToasts() {
  const list = useSyncExternalStore(toastStore.subscribe, toastStore.get, toastStore.get);
  if (!list.length) return null;
  return (
    <div className="m-toasts" aria-live="polite">
      {list.map((t) => (
        <div key={t.id} className={`m-toast ${t.kind}`}>
          <em>{TOAST_LABEL[t.kind]}</em>
          <b>{t.text}</b>
          {t.stamps > 0 && (
            <span>
              <StampIcon />+{t.stamps}
            </span>
          )}
        </div>
      ))}
    </div>
  );
}
