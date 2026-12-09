import { memo } from 'react';

// 背景の風景。面ごとに 1 色で塗った三角形だけで作る（質感の画像は使わない）。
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

const LAYERS = [
  ...ridge(7, 560, 210, 150, ['#9d8fd6', '#8f80cb', '#8474c0']),
  ...ridge(21, 680, 190, 130, ['#49bfae', '#3fb3a3', '#36a596']),
  ...ridge(40, 820, 170, 110, ['#278e86', '#21807b', '#1b716f']),
];

export const Backdrop = memo(function Backdrop() {
  return (
    <svg className="backdrop" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#4f62b8" />
          <stop offset="0.45" stopColor="#a892d4" />
          <stop offset="0.8" stopColor="#f6c4a4" />
        </linearGradient>
        <clipPath id="planet">
          <circle cx="1240" cy="210" r="150" />
        </clipPath>
      </defs>
      <rect width="1600" height="900" fill="url(#sky)" />
      <ellipse cx="1240" cy="210" rx="250" ry="46" fill="none" stroke="#fbe9cf" strokeWidth="14" transform="rotate(-18 1240 210)" opacity="0.55" />
      <circle cx="1240" cy="210" r="150" fill="#fbe3bf" />
      <g clipPath="url(#planet)">
        <polygon points="1090,60 1330,60 1250,360 1090,360" fill="#f3cfa6" />
        <polygon points="1090,250 1390,180 1390,360 1090,360" fill="#e9b98f" />
      </g>
      <path d="M 1004 287 A 250 46 -18 0 0 1476 133" fill="none" stroke="#fbe9cf" strokeWidth="14" />
      <circle cx="260" cy="150" r="34" fill="#fde9d2" />
      <circle cx="420" cy="90" r="9" fill="#fde9d2" opacity="0.8" />
      {LAYERS.map((t, i) => (
        <polygon key={i} points={t.pts} fill={t.fill} />
      ))}
    </svg>
  );
});
