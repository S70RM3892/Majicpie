import { memo, useId } from 'react';

// 背景の風景。面ごとに 1 色で塗った三角形だけで作る（質感の画像は使わない）。
// 色は全部 CSS 変数（背景スキンが書き換える）。括弧の中は既定の「薄明の谷」の色。
function noise(seed: number): () => number {
  let s = seed;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) | 0;
    return (s >>> 0) / 4294967296;
  };
}

/** 稜線から下を三角形で埋めた山並み */
function ridge(seed: number, baseY: number, height: number, step: number, tones: string[]) {
  const r = noise(seed);
  const top: [number, number][] = [];
  const mid: [number, number][] = [];
  for (let x = -step; x <= 1600 + step; x += step) {
    const y = baseY - height * (0.25 + 0.75 * r()) * (0.6 + 0.4 * Math.sin(x / 260 + seed));
    top.push([x + (r() - 0.5) * step * 0.4, y]);
    mid.push([x + step / 2, y + 60 + r() * 70]);
  }
  const out: { pts: string; fill: string }[] = [];
  const tone = () => tones[Math.floor(r() * tones.length)];
  for (let i = 0; i < top.length - 1; i++) {
    const [a, b, m] = [top[i], top[i + 1], mid[i]];
    out.push({ pts: `${a} ${b} ${m}`, fill: tone() });
    if (i > 0) out.push({ pts: `${mid[i - 1]} ${a} ${m}`, fill: tone() });
    if (i > 0) out.push({ pts: `${mid[i - 1]} ${m} ${m[0]},900 ${mid[i - 1][0]},900`, fill: tone() });
  }
  return out;
}

const v = (name: string, fallback: string) => `var(--${name}, ${fallback})`;
const A = [v('ridgeA1', '#9d8fd6'), v('ridgeA2', '#8f80cb'), v('ridgeA3', '#8474c0')];
const B = [v('ridgeB1', '#49bfae'), v('ridgeB2', '#3fb3a3'), v('ridgeB3', '#36a596')];
const C = [v('ridgeC1', '#278e86'), v('ridgeC2', '#21807b'), v('ridgeC3', '#1b716f')];

const layers = (k: number) => [...ridge(7, 560, 210, 150 * k, A), ...ridge(21, 680, 190, 130 * k, B), ...ridge(40, 820, 170, 110 * k, C)];
const FINE = layers(1);
// 小さな見本用。三角形を大きくして数を減らす
const COARSE = layers(2.4);

// 夜の背景だけに見える星（既定は透明）
const STARS = (() => {
  const r = noise(99);
  return Array.from({ length: 46 }, () => ({ x: r() * 1600, y: r() * 420, s: 2 + r() * 4 }));
})();

function Scenery({ coarse }: { coarse?: boolean }) {
  const id = useId().replace(/:/g, '');
  return (
    <>
      <defs>
        <linearGradient id={`sky${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: v('sky1', '#4f62b8') }} />
          <stop offset="0.45" style={{ stopColor: v('sky2', '#a892d4') }} />
          <stop offset="0.8" style={{ stopColor: v('sky3', '#f6c4a4') }} />
        </linearGradient>
        <clipPath id={`planet${id}`}>
          <circle cx="1240" cy="210" r="150" />
        </clipPath>
      </defs>
      <rect width="1600" height="900" fill={`url(#sky${id})`} />
      {STARS.map((s, i) => (
        <rect key={i} x={s.x} y={s.y} width={s.s} height={s.s} transform={`rotate(45 ${s.x} ${s.y})`} style={{ fill: v('star', 'transparent') }} />
      ))}
      <ellipse cx="1240" cy="210" rx="250" ry="46" fill="none" strokeWidth="14" transform="rotate(-18 1240 210)" opacity="0.55" style={{ stroke: v('ring', '#fbe9cf') }} />
      <circle cx="1240" cy="210" r="150" style={{ fill: v('planet', '#fbe3bf') }} />
      <g clipPath={`url(#planet${id})`}>
        <polygon points="1090,60 1330,60 1250,360 1090,360" style={{ fill: v('planet2', '#f3cfa6') }} />
        <polygon points="1090,250 1390,180 1390,360 1090,360" style={{ fill: v('planet3', '#e9b98f') }} />
      </g>
      <path d="M 1004 287 A 250 46 -18 0 0 1476 133" fill="none" strokeWidth="14" style={{ stroke: v('ring', '#fbe9cf') }} />
      <circle cx="260" cy="150" r="34" style={{ fill: v('moon', '#fde9d2') }} />
      <circle cx="420" cy="90" r="9" opacity="0.8" style={{ fill: v('moon', '#fde9d2') }} />
      {(coarse ? COARSE : FINE).map((t, i) => (
        <polygon key={i} points={t.pts} style={{ fill: t.fill }} />
      ))}
    </>
  );
}

export const Backdrop = memo(function Backdrop() {
  return (
    <svg className="backdrop" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <Scenery />
    </svg>
  );
});

/** 背景スキンの小さな見本。色は親要素の CSS 変数から読む */
export const MiniBackdrop = memo(function MiniBackdrop({ className = '' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <Scenery coarse />
    </svg>
  );
});
