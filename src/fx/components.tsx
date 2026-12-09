import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactElement } from 'react';
import { createPortal } from 'react-dom';
import type { RoundResult, Yaku } from '../engine/types';
import { attach } from './engine';
import { level, play, run, slam } from './recipes';

/** 全画面の canvas。#root の揺れに巻き込まれないよう body 直下に置く。 */
export function FxLayer(): ReactElement | null {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    attach(ref.current);
    return () => attach(null);
  }, []);
  if (typeof document === 'undefined') return null;
  return createPortal(<canvas ref={ref} className="fxLayer" aria-hidden="true" />, document.body);
}

// ── 帯 ──────────────────────────
type BannerKind = 'riichi' | 'pon' | 'tenpai' | 'fever' | 'ron' | 'tsumo' | 'info';
const BAND: Record<BannerKind, [string, string]> = {
  riichi: ['var(--coral)', 'var(--yellow)'],
  pon: ['var(--orange)', 'var(--yellow)'],
  tenpai: ['var(--teal)', 'var(--yellow)'],
  fever: ['var(--purple)', 'var(--yellow)'],
  ron: ['var(--coral)', 'var(--ink)'],
  tsumo: ['var(--teal)', 'var(--ink)'],
  info: ['var(--ink)', 'var(--teal)'],
};

export function Banner(props: { kind: BannerKind; text: string; sub?: string; color?: string }): ReactElement | null {
  const [on, setOn] = useState(true);
  const calm = useMemo(() => !level().motion, []);
  useEffect(() => {
    const t = window.setTimeout(() => setOn(false), 1500);
    return () => window.clearTimeout(t);
  }, []);
  if (!on) return null;
  const [c1, c2] = BAND[props.kind] ?? BAND.info;
  const style = { '--b1': props.color ?? c1, '--b2': c2 } as CSSProperties;
  const chars = Array.from(props.text);
  return (
    <div className={`fxBanner ${props.kind}${calm ? ' calm' : ''}`} style={style} role="status">
      <div className="bn">
        <i className="p2" />
        <i className="p1" />
        <i className="p3" />
        <div className="tx">
          <b aria-label={props.text}>
            {chars.map((ch, i) => (
              <span key={i} aria-hidden="true" style={{ animationDelay: `${0.1 + i * 0.045}s` }}>{ch}</span>
            ))}
          </b>
          {props.sub && <em>{props.sub}</em>}
        </div>
      </div>
    </div>
  );
}

// ── 連続正解 ────────────────────────
export function Combo(props: { n: number }): ReactElement | null {
  if (props.n < 2) return null;
  const t = props.n >= 20 ? 4 : props.n >= 10 ? 3 : props.n >= 5 ? 2 : 1;
  return (
    <div className={`fxCombo t${t}`} aria-live="polite">
      <span key={props.n} className="num">{props.n}</span>
      <span className="lb">連続正解</span>
    </div>
  );
}

// ── 役の発表 ────────────────────────
type Y = Yaku & { mult?: number; tier?: number; desc?: string };
const tierOfYaku = (y: Y) => y.tier ?? 0;
const multOf = (y: Y) => (y.mult && y.mult !== 1 ? y.mult : 0);

/** 安い役から順に、倍率の役は最後にまとめて出す（盛り上がりの順） */
function order(yaku: Y[]): Y[] {
  return yaku
    .map((y, i) => ({ y, i }))
    .sort((a, b) => (multOf(a.y) ? 1 : 0) - (multOf(b.y) ? 1 : 0) || tierOfYaku(a.y) - tierOfYaku(b.y) || a.i - b.i)
    .map((e) => e.y);
}

function topTier(result: RoundResult, list: Y[]): number {
  const t = (result as { tier?: number }).tier;
  if (typeof t === 'number') return t;
  if (list.some((y) => y.tier !== undefined)) return Math.max(0, ...list.map(tierOfYaku));
  // 役に tier が無い古い形: 点で決める
  return result.total >= 48000 ? 3 : result.total >= 16000 ? 2 : result.total >= 8000 ? 1 : 0;
}

/** 次の役を出すまでの間（ms）。重い役ほど溜める */
function gapBefore(y: Y): number {
  return 230 + tierOfYaku(y) * 170 + (multOf(y) ? 260 : 0);
}

export function YakuReveal(props: { result: RoundResult; onDone?: () => void }): ReactElement | null {
  const { result } = props;
  const list = useMemo(() => order(result.yaku as Y[]), [result]);
  const top = useMemo(() => topTier(result, list), [result, list]);
  const digits = useMemo(() => result.total.toLocaleString('en-US'), [result.total]);
  const nDigits = digits.replace(/\D/g, '').length;
  const [shown, setShown] = useState(0);
  const [phase, setPhase] = useState<'yaku' | 'count' | 'done'>(list.length ? 'yaku' : 'count');
  const [stopped, setStopped] = useState(0);
  const rows = useRef<(HTMLDivElement | null)[]>([]);
  const totalRef = useRef<HTMLDivElement>(null);
  const skipped = useRef(false);
  const onDone = useRef(props.onDone);
  useEffect(() => {
    onDone.current = props.onDone;
  });

  // 役を 1 つずつ
  useEffect(() => {
    if (phase !== 'yaku') return;
    if (shown < list.length) {
      const t = window.setTimeout(() => setShown(shown + 1), shown === 0 ? 150 : gapBefore(list[shown]));
      return () => window.clearTimeout(t);
    }
    const t = window.setTimeout(() => setPhase('count'), 380 + top * 160);
    return () => window.clearTimeout(t);
  }, [phase, shown, list, top]);

  // 出た役を叩きつける
  useEffect(() => {
    if (shown === 0 || skipped.current) return;
    const el = rows.current[shown - 1];
    const y = list[shown - 1];
    if (!el || !y) return;
    el.scrollIntoView({ block: 'nearest' });
    const r = el.getBoundingClientRect();
    slam(r.left + r.width / 2, r.top + r.height / 2, tierOfYaku(y), multOf(y) > 0);
  }, [shown, list]);

  // 合計: 桁が回り、左から順に止まる
  useEffect(() => {
    if (phase !== 'count') return;
    if (stopped >= nDigits) {
      setPhase('done');
      return;
    }
    const first = 650 + top * 260;
    const t = window.setTimeout(() => {
      play('stop');
      setStopped(stopped + 1);
    }, stopped === 0 ? first : 150 + top * 50);
    return () => window.clearTimeout(t);
  }, [phase, stopped, nDigits, top]);

  // 回っている間のカチカチ
  useEffect(() => {
    if (phase !== 'count') return;
    totalRef.current?.scrollIntoView({ block: 'nearest' });
    const t = window.setInterval(() => play('tick'), 60);
    return () => window.clearInterval(t);
  }, [phase]);

  // 止まりきったら大演出、少し置いて onDone
  useEffect(() => {
    if (phase !== 'done') return;
    if (result.type !== 'draw' && result.total > 0) {
      const r = totalRef.current?.getBoundingClientRect();
      run(top >= 3 ? 'yakuman' : top >= 2 ? 'bigwin' : 'win', r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : {});
    }
    const t = window.setTimeout(() => onDone.current?.(), 700);
    return () => window.clearTimeout(t);
  }, [phase, result, top]);

  const skip = () => {
    if (phase === 'done') return;
    skipped.current = true;
    setShown(list.length);
    setStopped(nDigits);
    setPhase('done');
  };

  const base = list.reduce((s, y) => s + y.pts, 0);
  const mults = list.filter((y) => multOf(y)).map(multOf);
  // 式は合計と合うときだけ出す（端数の丸めなどで合わない式は見せない）
  const showCalc = mults.length > 0 && Math.abs(base * mults.reduce((a, m) => a * m, 1) - result.total) < 100;
  let di = 0;
  return (
    <div className={`fxReveal top${top}`} onPointerDown={skip} role="presentation">
      <div className="fxYaku">
        {list.slice(0, shown).map((y, i) => {
          const t = tierOfYaku(y);
          const m = multOf(y);
          return (
            <div key={i} ref={(el) => { rows.current[i] = el; }} className={`yk t${t}${m ? ' mult' : ''}`} title={y.desc}>
              <span className="nm">
                <b>{y.name}</b>
                {t >= 2 && y.desc && <small>{y.desc}</small>}
              </span>
              <span className="pt">
                {y.pts > 0 && <span>+{y.pts.toLocaleString('en-US')}</span>}
                {m > 0 && <i className="x">×{m}</i>}
              </span>
            </div>
          );
        })}
      </div>
      {phase !== 'yaku' && (
        <div ref={totalRef} className={`fxTotal${phase === 'done' ? ' land' : ''}`}>
          {showCalc && (
            <span className="calc">
              {base.toLocaleString('en-US')}
              {mults.map((m, i) => <i key={i} className="x">×{m}</i>)}
              <span>=</span>
            </span>
          )}
          <span className="sum" aria-label={`${result.total}点`}>
            {Array.from(digits).map((ch, i) => {
              if (!/\d/.test(ch)) return <span key={i} className="sep">{ch}</span>;
              const idx = di++;
              return idx < stopped || phase === 'done'
                ? <span key={i} className="reel stop">{ch}</span>
                : (
                  <span key={i} className="reel">
                    <span className="strip" style={{ animationDelay: `${-idx * 0.07}s` }}>
                      {'01234567890'.split('').map((d, k) => <span key={k}>{d}</span>)}
                    </span>
                  </span>
                );
            })}
            <span className="unit">点</span>
          </span>
        </div>
      )}
    </div>
  );
}
