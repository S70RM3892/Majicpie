// スキンの見本。CSS 変数を要素に直接載せ、その中だけ色を変えて描く（絵のファイルなし）。
import type { CSSProperties, ReactNode } from 'react';
import { MiniBackdrop } from '../ui/Backdrop';
import type { SkinSlot } from './index';
import type { SkinDef } from './skins';

export const varsStyle = (vars: Record<string, string>) => vars as CSSProperties;

const WORDS = [
  ['orbit', '軌道'],
  ['H₂O', '水'],
  ['vivid', '鮮やか'],
];

function Emblem({ shape, ink }: { shape: number; ink: number }) {
  const c = ['#c5402d', '#1e7a52', '#26408b'][ink];
  return (
    <svg className="m-emblem" viewBox="0 0 20 10" aria-hidden>
      {shape === 0 && <circle cx="10" cy="5" r="4" fill={c} />}
      {shape === 1 && <rect x="8" y="0.5" width="4" height="9" rx="1.5" fill={c} />}
      {shape === 2 && <polygon points="10,0.5 14.5,5 10,9.5 5.5,5" fill={c} />}
    </svg>
  );
}

export function MiniTile({ i = 0, back }: { i?: number; back?: boolean }) {
  if (back) return <i className="m-tile back" />;
  const [face, group] = WORDS[i % WORDS.length];
  return (
    <i className="m-tile">
      <Emblem shape={i % 3} ink={(i + 1) % 3} />
      <b>{face}</b>
      <small>{group}</small>
    </i>
  );
}

function TableArt({ children }: { children?: ReactNode }) {
  return (
    <div className="m-table">
      <div className="m-felt">{children}</div>
    </div>
  );
}

const SHAPES = [
  'M0,-9 L8,5 L-8,5 Z',
  'M-6,-6 H6 V6 H-6 Z',
  'M0,-8 L7,-4 L7,4 L0,8 L-7,4 L-7,-4 Z',
  'M0,-9 L2.6,-3 L9,-2.8 L4,1.4 L5.6,8 L0,4.4 L-5.6,8 L-4,1.4 L-9,-2.8 L-2.6,-3 Z',
];
// 粒の見本の配置（固定。乱数にすると見本ごとに揺れて落ち着かない）
const BITS = [
  [18, 30, 0, 1, 20], [42, 18, 3, 2, -10], [64, 40, 1, 3, 30], [84, 22, 2, 4, 0], [30, 62, 2, 4, 15],
  [55, 70, 0, 1, -25], [78, 66, 3, 2, 40], [12, 80, 1, 3, 10], [92, 52, 0, 2, 55], [46, 46, 3, 1, 0],
];

export function FxBits({ big }: { big?: boolean }) {
  return (
    <svg className="m-bits" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
      {BITS.map(([x, y, s, c, r], i) => (
        <path key={i} d={SHAPES[s]} transform={`translate(${x} ${y}) rotate(${r}) scale(${big ? 0.8 : 1} ${big ? 1.4 : 1.6})`} style={{ fill: `var(--fx${c})` }} />
      ))}
    </svg>
  );
}

export function FrameArt({ label = '探' }: { label?: string }) {
  return (
    <span className="m-frame">
      <span>{label}</span>
    </span>
  );
}

export function CutinArt() {
  return (
    <div className="m-cut">
      <div className="m-band">
        <span className="m-band1" />
        <span className="m-band2" />
      </div>
      <b>ロン</b>
    </div>
  );
}

/** 1 つのスキンの見本 */
export function SkinArt({ slot }: { slot: SkinSlot }) {
  switch (slot) {
    case 'tile':
      return (
        <div className="m-art tileArt">
          <MiniTile i={0} />
          <MiniTile i={1} />
          <MiniTile back />
        </div>
      );
    case 'table':
      return (
        <div className="m-art tableArt">
          <TableArt>
            <MiniTile back />
            <MiniTile back />
            <MiniTile back />
          </TableArt>
        </div>
      );
    case 'world':
      return (
        <div className="m-art worldArt">
          <MiniBackdrop />
        </div>
      );
    case 'cutin':
      return (
        <div className="m-art cutArt">
          <CutinArt />
        </div>
      );
    case 'fx':
      return (
        <div className="m-art fxArt">
          <FxBits />
        </div>
      );
    case 'frame':
      return (
        <div className="m-art frameArt">
          <FrameArt />
        </div>
      );
  }
}

// 持っていないスキンの影絵: 形はそのまま、色は全部灰色にする
const G = ['#cfc8b8', '#bdb6a6', '#aaa393', '#9a9383'];
const SHADOW: Record<string, string> = {
  '--ivory': G[0], '--ivory2': G[1], '--ivoryHi': G[0], '--ivoryLo': G[1], '--tileBack': G[2], '--tileBack2': G[3], '--tileInk': G[0], '--tileInk2': G[0], '--tileArt': 'none',
  '--felt': G[2], '--felt2': G[2], '--felt3': G[3], '--rim': G[0], '--rimEdge': G[1],
  '--sky1': G[0], '--sky2': G[0], '--sky3': G[0], '--planet': G[1], '--planet2': G[1], '--planet3': G[1], '--ring': G[1], '--moon': G[1], '--star': 'transparent',
  '--cut1': G[2], '--cut2': G[3], '--cutBg': G[0], '--fx1': G[2], '--fx2': G[3], '--fx3': G[2], '--fx4': G[3], '--frame1': G[2], '--frame2': G[3],
};
for (const k of ['A', 'B', 'C']) for (const i of [1, 2, 3]) SHADOW[`--ridge${k}${i}`] = G[k === 'A' ? 1 : k === 'B' ? 2 : 3];

export function SkinPreview({ skin, locked, className = '' }: { skin: SkinDef; locked?: boolean; className?: string }) {
  return (
    <div className={`m-prev ${locked ? 'shadow' : ''} ${className}`} style={varsStyle(locked ? SHADOW : skin.vars)}>
      <SkinArt slot={skin.slot} />
    </div>
  );
}

/** 着せ替えの大きな見本: 背景・卓・牌・枠・粒・帯を 1 枚の絵に */
export function Scene({ vars, focus }: { vars: Record<string, string>; focus: SkinSlot }) {
  return (
    <div className={`m-scene focus-${focus}`} style={varsStyle(vars)}>
      <MiniBackdrop className="m-sceneSky" />
      <div className="m-sceneCut">
        <CutinArt />
      </div>
      <div className="m-sceneTable">
        <TableArt>
          <MiniTile i={0} />
          <MiniTile i={1} />
          <MiniTile i={2} />
        </TableArt>
      </div>
      <div className="m-sceneBits">
        <FxBits big />
      </div>
      <div className="m-sceneMe">
        <FrameArt label="あ" />
      </div>
    </div>
  );
}
