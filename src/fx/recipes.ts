// 出来事ごとの演出の組み合わせ（粒・色の面・揺れ・音・振動）。
import { getPrefs } from '../settings';
import type { FxName, FxOpts } from './index';
import { play, playCharge } from './audio';
import { Shape, emitter, particle, plane, shake, size, type Particle } from './engine';

interface Level {
  /** 粒の数の倍率 */
  mul: number;
  /** 揺れ・色の面を出すか */
  motion: boolean;
}

let reducedMq: MediaQueryList | null = null;

export function level(): Level {
  if (!reducedMq && typeof matchMedia !== 'undefined') reducedMq = matchMedia('(prefers-reduced-motion: reduce)');
  const v = reducedMq?.matches ? 'low' : getPrefs().fx;
  if (v === 'low') return { mul: 0.2, motion: false };
  if (v === 'normal') return { mul: 0.5, motion: true };
  return { mul: 1, motion: true };
}

// ── 色 ──────────────────────────
interface Palette { fx: string[]; ink: string; paper: string; yellow: string; coral: string; teal: string; purple: string; orange: string; green: string }
let palCache: Palette | null = null;
let palAt = 0;

export function palette(): Palette {
  const t = performance.now();
  if (palCache && t - palAt < 400) return palCache;
  const cs = getComputedStyle(document.documentElement);
  const v = (name: string, fb: string) => cs.getPropertyValue(name).trim() || fb;
  const orange = v('--orange', '#f08a2e');
  const teal = v('--teal', '#2ea69a');
  const yellow = v('--yellow', '#f2c230');
  const coral = v('--coral', '#e2594a');
  palCache = {
    fx: [v('--fx1', orange), v('--fx2', teal), v('--fx3', yellow), v('--fx4', coral)],
    ink: v('--ink', '#27304d'), paper: v('--paper', '#f7f2e6'),
    yellow, coral, teal, orange, purple: v('--purple', '#7d63b8'), green: v('--green', '#3a9f66'),
  };
  palAt = t;
  return palCache;
}

// ── 粒の部品 ──────────────────────
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(a: readonly T[]): T => a[(Math.random() * a.length) | 0];
const SHARDS = [Shape.Tri, Shape.Square, Shape.Hex, Shape.Star, Shape.Diamond] as const;

interface BurstOpts {
  speed: [number, number];
  size: [number, number];
  life: [number, number];
  shapes?: readonly Shape[];
  colors: readonly string[];
  g?: number;
  drag?: number;
  /** 方向（ラジアン）と広がり。無ければ全方向 */
  angle?: number;
  spread?: number;
  spin?: number;
  delay?: number;
}

function n(base: number, L: Level, min = 1): number {
  return Math.max(min, Math.round(base * L.mul));
}

function burst(x: number, y: number, count: number, o: BurstOpts): void {
  for (let i = 0; i < count; i++) {
    const p = particle();
    if (!p) return;
    const a = o.angle === undefined ? Math.random() * Math.PI * 2 : o.angle + (Math.random() - 0.5) * (o.spread ?? 1);
    const sp = rnd(o.speed[0], o.speed[1]);
    p.x = x; p.y = y;
    p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp;
    p.size = rnd(o.size[0], o.size[1]);
    p.life = rnd(o.life[0], o.life[1]);
    p.g = o.g ?? 900;
    p.drag = o.drag ?? 1.6;
    p.shape = pick(o.shapes ?? SHARDS);
    p.color = pick(o.colors);
    p.vr = rnd(-1, 1) * (o.spin ?? 9);
    p.delay = o.delay ?? 0;
    if (p.shape === Shape.Confetti) { p.wobV = rnd(5, 11); p.drag = 1.2; }
  }
}

function ring(x: number, y: number, color: string, r: number, life: number, thick = 10, delay = 0): void {
  const p = particle();
  if (!p) return;
  p.x = x; p.y = y; p.g = 0; p.shape = Shape.Ring; p.color = color;
  p.size = r * 0.15; p.gs = (r * 0.85) / life; p.life = life; p.delay = delay;
  // 輪の太さは単位円に対する比なので、最終半径で割る
  p.wobV = thick / r;
  p.rot = 0;
}

function label(x: number, y: number, text: string, px: number, color: string, life = 1.1, delay = 0): void {
  const p = particle();
  if (!p) return;
  p.x = x; p.y = y; p.vy = -90; p.g = 0; p.drag = 1.5; p.rot = 0;
  p.shape = Shape.Text; p.text = text; p.size = px; p.color = color; p.color2 = palette().ink;
  p.life = life; p.delay = delay;
}

function confetti(p: Particle, colors: readonly string[]): void {
  p.shape = Shape.Confetti;
  p.color = pick(colors);
  p.size = rnd(5, 9);
  p.wobV = rnd(5, 11);
  p.vr = rnd(-4, 4);
  p.drag = 1.2;
  p.g = 380;
}

/** 上から紙吹雪が降り続ける */
function rain(dur: number, rate: number, colors: readonly string[], delay = 0): void {
  emitter({
    dur, rate, delay,
    spawn: (p, w) => {
      confetti(p, colors);
      p.x = rnd(-20, w + 20); p.y = -20;
      p.vx = rnd(-60, 60); p.vy = rnd(60, 160);
      p.life = rnd(3, 4.5);
      if (Math.random() < 0.2) { p.shape = pick(SHARDS); p.size = rnd(4, 7); }
    },
  });
}

/** 画面の下の両隅から紙吹雪を打ち上げる */
function cannons(count: number, colors: readonly string[], delay = 0): void {
  const { w, h } = size();
  const power = Math.sqrt(h) * 46;
  for (const side of [0, 1]) {
    for (let i = 0; i < count; i++) {
      const p = particle();
      if (!p) return;
      confetti(p, colors);
      p.x = side ? w + 10 : -10; p.y = h + 10;
      const a = side ? rnd(-2.25, -1.85) : rnd(-1.3, -0.9);
      const sp = rnd(0.55, 1.05) * power;
      p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp;
      p.drag = 1.1; p.g = 520;
      p.life = rnd(2.4, 3.6);
      p.delay = delay + Math.random() * 0.12;
      // 紙吹雪の落ちる速さの上限は上昇中には効かない
    }
  }
}

/** 花火: 輪 + 放射の粒 */
function firework(x: number, y: number, colors: readonly string[], count: number, delay = 0): void {
  ring(x, y, colors[0], 140, 0.5, 12, delay);
  burst(x, y, count, { speed: [220, 620], size: [4, 9], life: [0.8, 1.4], colors, g: 300, drag: 2.2, delay, shapes: [Shape.Diamond, Shape.Star, Shape.Tri] });
}

function vibrate(pattern: number | number[]): void {
  if (!getPrefs().haptics) return;
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // 振動できなくてもよい
  }
}

function sh(L: Level, px: number, ms: number, delay = 0): void {
  if (!L.motion) return;
  if (delay) window.setTimeout(() => shake(px, ms), delay);
  else shake(px, ms);
}

function num(text: string | undefined): number {
  const m = /\d+/.exec(text ?? '');
  return m ? Number(m[0]) : 0;
}

// ── 本体 ──────────────────────────
export function run(name: FxName, opts: FxOpts = {}): void {
  if (typeof window === 'undefined') return;
  const L = level();
  const { w, h } = size();
  const x = opts.x ?? w / 2;
  const y = opts.y ?? h / 2;
  const pw = Math.max(0, Math.min(1, opts.power ?? 1));
  const P = palette();
  const fxc = P.fx;
  const all = [...fxc, P.paper, P.purple];
  const short = Math.min(w, h);
  const big = Math.max(26, short * 0.09);
  let sfxN = 0;
  // 数字だけの text は「数」として使う（連続正解の数など）。文字として出すのは combo と coin だけ
  let text = opts.text;
  if (text !== undefined && /^\s*\d+\s*$/.test(text) && name !== 'combo') text = name === 'coin' ? `+${text.trim()}` : undefined;

  switch (name) {
    case 'draw':
      burst(x, y, n(4, L, 2), { speed: [60, 160], size: [2.5, 4.5], life: [0.25, 0.4], colors: [P.paper, fxc[1]], g: 200, drag: 4, shapes: [Shape.Square, Shape.Diamond] });
      break;
    case 'discard':
      // 捨てた牌の場所で小さく。自分の打牌だけ輪と振動を付ける
      burst(x, y, n(4 + 8 * pw, L, 2), { speed: [70, 150 + 160 * pw], size: [2.5, 4 + 2 * pw], life: [0.25, 0.42], colors: [P.paper, fxc[0], P.ink], g: 300, drag: 4, shapes: [Shape.Square, Shape.Tri] });
      if (pw >= 0.5) {
        ring(x, y, P.paper, 34, 0.24, 6);
        vibrate(8);
      }
      break;
    case 'select':
      burst(x, y, n(3, L, 1), { speed: [60, 140], size: [2.5, 4], life: [0.2, 0.32], colors: [fxc[2]], g: 0, drag: 5, shapes: [Shape.Diamond] });
      break;
    case 'correct': {
      sfxN = num(opts.text);
      burst(x, y, n(20 * (0.6 + 0.4 * pw), L, 4), { speed: [260, 560], size: [5, 10], life: [0.5, 0.85], colors: [fxc[2], P.paper, fxc[0], P.green], angle: -Math.PI / 2, spread: 2.2 });
      ring(x, y, P.paper, 70, 0.35, 9);
      ring(x, y, P.green, 110, 0.45, 5, 0.06);
      vibrate(15);
      break;
    }
    case 'combo': {
      const c = Math.max(2, num(text) || 2);
      sfxN = c;
      const cols = c >= 20 ? [P.purple, P.yellow, P.coral, P.paper] : c >= 10 ? [P.coral, P.yellow, P.paper] : c >= 5 ? [P.orange, P.yellow, P.paper] : [fxc[2], P.paper, fxc[0]];
      burst(x, y, n(Math.min(100, 20 + c * 4), L, 5), { speed: [300, 600 + c * 12], size: [4, 8 + Math.min(c, 20) * 0.2], life: [0.6, 1.1], colors: cols, angle: -Math.PI / 2, spread: 2.6, shapes: [Shape.Star, Shape.Diamond, Shape.Tri] });
      ring(x, y, cols[0], 80 + Math.min(c, 30) * 4, 0.4, 12);
      if (c >= 10) ring(x, y, cols[1], 130 + c * 3, 0.55, 8, 0.08);
      // 5 の倍数は節目: 下の両隅から紙吹雪
      if (c % 5 === 0) cannons(n(Math.min(50, 12 + c), L, 3), cols, 0.05);
      if (c >= 20 && L.motion) plane({ kind: 'wipe', color: cols[0], color2: cols[1], dur: 0.4, alpha: 0.85 });
      if (text && /^\d+$/.test(text.trim())) text = `${c} 連続!`;
      sh(L, c >= 10 ? 6 : 0, 200);
      vibrate(c >= 10 ? [15, 30, 25] : 15);
      break;
    }
    case 'wrong':
      burst(x, y, n(10, L, 3), { speed: [120, 300], size: [4, 7], life: [0.4, 0.7], colors: [P.ink, P.coral], g: 1400, shapes: [Shape.Square, Shape.Tri] });
      sh(L, 7, 260);
      vibrate([40, 30, 40]);
      break;
    case 'pon': {
      const k = 0.5 + 0.5 * pw;
      // 取った牌の場所から席へ、粒が吸い寄せられる
      if (opts.fromX !== undefined && opts.fromY !== undefined) {
        const fx0 = opts.fromX;
        const fy0 = opts.fromY;
        for (let i = 0; i < n(16 * k, L, 3); i++) {
          const p = particle();
          if (!p) break;
          const life = rnd(0.16, 0.26);
          p.x = fx0 + rnd(-26, 26); p.y = fy0 + rnd(-18, 18);
          p.vx = (x - p.x) / life; p.vy = (y - p.y) / life;
          p.g = 0; p.drag = 0; p.life = life; p.size = rnd(4, 8);
          p.shape = pick([Shape.Square, Shape.Diamond]); p.color = pick([P.orange, P.yellow, P.paper]);
          p.vr = rnd(-8, 8);
        }
        ring(fx0, fy0, P.paper, 40, 0.22, 6);
      }
      const d = opts.fromX !== undefined ? 0.2 : 0;
      burst(x, y, n(46 * k, L, 6), { speed: [300, 520 + 300 * pw], size: [5, 8 + 3 * pw], life: [0.45, 0.85], colors: [P.orange, P.yellow, P.paper, P.ink], drag: 3, delay: d });
      burst(x, y, n(10 * k, L, 2), { speed: [120, 260], size: [9, 14], life: [0.5, 0.8], colors: [P.orange, P.paper], drag: 3.4, g: 600, shapes: [Shape.Square], delay: d });
      ring(x, y, P.orange, 70 + 60 * pw, 0.35, 14, d);
      ring(x, y, P.ink, 100 + 80 * pw, 0.42, 6, d + 0.05);
      if (pw >= 1) ring(x, y, P.yellow, 240, 0.55, 5, d + 0.1);
      sh(L, 4 + 7 * pw, 240, d * 1000);
      if (pw >= 1) vibrate(30);
      break;
    }
    case 'riichi': {
      // 色の帯が画面を横切り、宣言した席から柱が立つ
      if (L.motion) plane({ kind: 'wipe', color: P.coral, color2: P.yellow, dur: 0.5, alpha: pw >= 1 ? 0.92 : 0.7 });
      burst(x, y, n(55, L, 8), { speed: [320, 820], size: [5, 11], life: [0.5, 0.9], colors: [P.coral, P.yellow, P.paper], drag: 2.6, delay: 0.12 });
      ring(x, y, P.coral, 160, 0.45, 16, 0.12);
      ring(x, y, P.yellow, 230, 0.55, 8, 0.18);
      ring(x, y, P.paper, 320, 0.7, 5, 0.26);
      emitter({
        dur: 0.7, rate: 110 * L.mul, delay: 0.15,
        spawn: (p) => {
          p.shape = pick([Shape.Diamond, Shape.Tri, Shape.Star]);
          p.color = pick([P.coral, P.yellow, P.paper]);
          p.x = x + rnd(-22, 22); p.y = y + rnd(-10, 10);
          p.vx = rnd(-40, 40); p.vy = rnd(-760, -360);
          p.g = 500; p.drag = 1.2; p.size = rnd(4, 9); p.life = rnd(0.6, 1); p.vr = rnd(-7, 7);
        },
      });
      sh(L, 6 + 6 * pw, 320, 120);
      vibrate(pw >= 1 ? [20, 40, 60] : 20);
      break;
    }
    case 'tenpai': {
      // 自分の手牌の幅いっぱいに、星が立ちのぼる
      const half = Math.min(w * 0.3, 320);
      for (let i = -2; i <= 2; i++) {
        burst(x + (i * half) / 2, y, n(12, L, 2), { speed: [200, 480], size: [4, 8], life: [0.7, 1.2], colors: [P.yellow, P.paper, P.teal], g: -160, drag: 2.4, angle: -Math.PI / 2, spread: 1.2, shapes: [Shape.Star, Shape.Diamond], delay: Math.abs(i) * 0.07 });
      }
      ring(x, y, P.paper, 150, 0.45, 10);
      ring(x, y, P.teal, 230, 0.6, 6, 0.1);
      sh(L, 5, 200);
      vibrate([15, 30, 15]);
      break;
    }
    case 'win':
      if (L.motion) {
        plane({ kind: 'wipe', color: fxc[0], color2: fxc[2], dur: 0.45, alpha: 0.9 });
        plane({ kind: 'rays', color: P.paper, dur: 2.2, alpha: 0.2, x, y, delay: 0.2 });
      }
      firework(x, y, [fxc[0], fxc[2], P.paper, fxc[1]], n(150, L, 15), 0.15);
      cannons(n(40, L, 4), all, 0.2);
      rain(2.6, 45 * L.mul, all, 0.4);
      sh(L, 13, 420, 150);
      vibrate([30, 40, 80]);
      break;
    case 'bigwin':
      if (L.motion) {
        plane({ kind: 'wipe', color: fxc[0], color2: fxc[2], dur: 0.45, alpha: 0.92 });
        plane({ kind: 'wipe', color: fxc[1], color2: fxc[3], dur: 0.45, alpha: 0.92, dir: -1, delay: 0.18 });
        plane({ kind: 'rays', color: P.paper, dur: 3.2, alpha: 0.22, x, y, delay: 0.35 });
      }
      firework(x, y, [fxc[0], fxc[2], P.paper, fxc[3]], n(200, L, 20), 0.3);
      firework(w * 0.22, h * 0.3, [fxc[1], P.paper, fxc[2]], n(60, L, 6), 0.9);
      firework(w * 0.78, h * 0.28, [fxc[3], P.paper, fxc[0]], n(60, L, 6), 1.2);
      cannons(n(70, L, 6), all, 0.3);
      cannons(n(50, L, 4), all, 1.1);
      rain(5, 75 * L.mul, all, 0.5);
      sh(L, 18, 600, 300);
      vibrate([40, 40, 40, 40, 140]);
      break;
    case 'yakuman': {
      if (L.motion) {
        // 色の面で画面全体を何度も塗り替える（1 秒に 3 回を超えない）
        const seq = [[fxc[3], fxc[2]], [fxc[1], fxc[0]], [P.purple, fxc[2]], [fxc[0], fxc[3]], [fxc[2], fxc[1]], [P.ink, fxc[2]]];
        seq.forEach(([a, b], i) => plane({ kind: 'fill', color: a, color2: b, dur: 0.32, delay: i * 0.4 }));
        plane({ kind: 'stripes', color: P.paper, dur: 2.4, alpha: 0.35, delay: 0.1 });
        plane({ kind: 'rays', color: P.paper, dur: 5.5, alpha: 0.22, x, y, delay: 2.4 });
        plane({ kind: 'rays', color: P.paper, dur: 5.5, alpha: 0.12, x, y, dir: -1, delay: 2.5 });
      }
      for (let i = 0; i < 6; i++) {
        const fx0 = i === 0 ? x : rnd(w * 0.15, w * 0.85);
        const fy0 = i === 0 ? y : rnd(h * 0.15, h * 0.55);
        firework(fx0, fy0, [all[i % all.length], P.paper, fxc[2]], n(i === 0 ? 160 : 55, L, 6), 0.2 + i * 0.4);
      }
      cannons(n(80, L, 6), all, 0.4);
      cannons(n(60, L, 5), all, 1.6);
      cannons(n(60, L, 5), all, 2.8);
      rain(8, 80 * L.mul, all, 0.6);
      sh(L, 24, 900, 200);
      sh(L, 14, 600, 1700);
      sh(L, 10, 500, 2900);
      vibrate([60, 40, 60, 40, 60, 40, 300]);
      break;
    }
    case 'lose':
      burst(x, y, n(14, L, 3), { speed: [40, 140], size: [5, 9], life: [1.2, 1.8], colors: [P.ink, '#8a91aa', P.paper], g: 160, drag: 2, shapes: [Shape.Square, Shape.Hex] });
      vibrate(60);
      break;
    case 'drawGame':
      burst(x, y, n(12, L, 3), { speed: [60, 180], size: [5, 8], life: [0.9, 1.4], colors: [P.teal, P.paper], g: 200, drag: 2, shapes: [Shape.Square, Shape.Hex] });
      break;
    case 'coin': {
      const c = Math.max(3, Math.round((5 + 7 * pw) * Math.max(0.4, L.mul)));
      const floor = Math.min(h - 10, y + 60 + short * 0.12);
      for (let i = 0; i < c; i++) {
        const p = particle();
        if (!p) break;
        p.shape = Shape.Coin; p.color = P.yellow; p.color2 = '#c5901a';
        p.x = x + rnd(-10, 10); p.y = y;
        p.vx = rnd(-220, 220); p.vy = rnd(-620, -360);
        p.g = 1500; p.drag = 0.3; p.size = rnd(11, 16); p.rot = 0; p.vr = 0;
        p.wobV = rnd(9, 16); p.floor = floor; p.life = rnd(1.3, 1.8); p.delay = i * 0.025;
      }
      burst(x, y, n(8, L, 2), { speed: [120, 260], size: [3, 5], life: [0.3, 0.5], colors: [P.yellow, P.paper], g: 0, drag: 4, shapes: [Shape.Diamond] });
      if (text) { label(x, y - 30, text, big * 0.8, P.yellow, 1); text = undefined; }
      vibrate(10);
      break;
    }
    case 'levelup':
      if (L.motion) plane({ kind: 'rays', color: P.paper, dur: 1.6, alpha: 0.22, x, y });
      ring(x, y, P.yellow, 180, 0.5, 14);
      ring(x, y, fxc[1], 260, 0.65, 8, 0.1);
      emitter({
        dur: 0.9, rate: 160 * L.mul, delay: 0,
        spawn: (p, ww, hh) => {
          p.shape = pick([Shape.Tri, Shape.Diamond, Shape.Star]);
          p.color = pick([P.yellow, fxc[1], P.paper]);
          p.x = rnd(0, ww); p.y = hh + 10; p.vy = rnd(-900, -500); p.vx = 0;
          p.g = 300; p.drag = 0.8; p.size = rnd(4, 9); p.life = rnd(1, 1.6); p.vr = rnd(-6, 6);
        },
      });
      text ??= 'LEVEL UP!';
      sh(L, 8, 260);
      vibrate([20, 30, 20, 30, 60]);
      break;
    case 'achievement':
      burst(x, y, n(40, L, 6), { speed: [200, 520], size: [5, 10], life: [0.6, 1.1], colors: [P.yellow, P.paper, fxc[0]], drag: 2.4, g: 200, shapes: [Shape.Star] });
      ring(x, y, P.yellow, 130, 0.45, 12);
      vibrate([15, 40, 15]);
      break;
    case 'gachaN':
      burst(x, y, n(22, L, 4), { speed: [180, 420], size: [4, 8], life: [0.5, 0.8], colors: [P.paper, '#9fb0c8', P.teal], drag: 3, shapes: [Shape.Square, Shape.Hex] });
      ring(x, y, P.paper, 110, 0.35, 10);
      vibrate(20);
      break;
    case 'gachaR':
      burst(x, y, n(50, L, 6), { speed: [240, 600], size: [4, 9], life: [0.6, 1], colors: [P.teal, '#4aa3df', P.paper], drag: 2.6 });
      ring(x, y, P.teal, 140, 0.4, 12);
      ring(x, y, P.paper, 200, 0.5, 6, 0.08);
      sh(L, 6, 200);
      vibrate([20, 30, 30]);
      break;
    case 'gachaSR':
      if (L.motion) {
        plane({ kind: 'wipe', color: P.purple, color2: P.yellow, dur: 0.45, alpha: 0.9 });
        plane({ kind: 'rays', color: P.paper, dur: 1.6, alpha: 0.22, x, y, delay: 0.15 });
      }
      firework(x, y, [P.purple, P.yellow, P.paper], n(110, L, 12), 0.12);
      cannons(n(25, L, 3), [P.purple, P.yellow, P.paper], 0.2);
      sh(L, 11, 320, 120);
      vibrate([30, 30, 30, 30, 80]);
      break;
    case 'gachaSSR': {
      const gold = [P.yellow, P.coral, P.orange, P.paper, P.purple, P.teal];
      if (L.motion) {
        plane({ kind: 'fill', color: P.yellow, color2: P.coral, dur: 0.32 });
        plane({ kind: 'fill', color: P.purple, color2: P.yellow, dur: 0.32, delay: 0.4 });
        plane({ kind: 'rays', color: P.paper, dur: 3, alpha: 0.24, x, y, delay: 0.3 });
      }
      firework(x, y, gold, n(200, L, 20), 0.1);
      firework(w * 0.25, h * 0.3, gold, n(50, L, 5), 0.7);
      firework(w * 0.75, h * 0.3, gold, n(50, L, 5), 0.95);
      cannons(n(60, L, 5), gold, 0.3);
      rain(3.2, 70 * L.mul, gold, 0.5);
      sh(L, 18, 600, 100);
      vibrate([50, 30, 50, 30, 200]);
      break;
    }
    case 'fever':
      if (L.motion) {
        plane({ kind: 'stripes', color: P.paper, dur: 1.6, alpha: 0.3 });
        plane({ kind: 'wipe', color: P.purple, color2: P.yellow, dur: 0.45, alpha: 0.9 });
      }
      cannons(n(50, L, 4), [P.purple, P.yellow, P.coral, P.paper], 0.1);
      rain(2, 50 * L.mul, [P.purple, P.yellow, P.coral], 0.3);
      sh(L, 10, 300);
      vibrate([20, 20, 20, 20, 20, 20, 80]);
      break;
  }
  if (text) label(x, y - big * 0.4, text, name === 'levelup' || name === 'fever' ? big * 1.4 : big, name === 'wrong' ? P.coral : P.paper, 1.2);
  play(name, sfxN);
}

/** ガチャなどの溜め: 粒が 1 点に吸い込まれ、音が上がっていく。 */
export function charge(seconds = 1, opts: FxOpts = {}): void {
  if (typeof window === 'undefined') return;
  const L = level();
  const { w, h } = size();
  const x = opts.x ?? w / 2;
  const y = opts.y ?? h / 2;
  const P = palette();
  const cols = [P.paper, P.yellow, ...P.fx];
  emitter({
    dur: seconds, rate: 120 * L.mul, delay: 0,
    spawn: (p) => {
      const a = Math.random() * Math.PI * 2;
      const r = rnd(150, 300);
      const life = rnd(0.35, 0.55);
      p.x = x + Math.cos(a) * r; p.y = y + Math.sin(a) * r;
      p.vx = (-Math.cos(a) * r) / life; p.vy = (-Math.sin(a) * r) / life;
      p.g = 0; p.drag = 0; p.life = life; p.size = rnd(4, 8);
      p.rot = a; p.shape = pick([Shape.Diamond, Shape.Tri, Shape.Square]); p.color = pick(cols);
    },
  });
  // 縮んでいく輪（溜めの拍）
  if (L.motion) {
    for (let t = 0; t < seconds - 0.1; t += 0.35) {
      const p = particle();
      if (!p) break;
      p.x = x; p.y = y; p.g = 0; p.shape = Shape.Ring; p.color = pick([P.paper, P.yellow]);
      p.size = 160; p.gs = -360; p.life = 0.4; p.delay = t; p.wobV = 6 / 160; p.rot = 0;
    }
  }
  if (L.motion) window.setTimeout(() => shake(3, Math.max(100, seconds * 1000 - 100)), 100);
  playCharge(seconds);
}

/** YakuReveal 用: 役を叩きつけたときの小さな破裂。 */
export function slam(x: number, y: number, tier: number, mult: boolean): void {
  const L = level();
  const P = palette();
  const cols = tier >= 3 ? [P.coral, P.yellow, P.paper] : tier >= 2 ? [P.purple, P.yellow, P.paper] : tier >= 1 ? [P.teal, P.yellow, P.paper] : [P.paper, P.fx[0]];
  burst(x, y, n(mult ? 26 : 6 + tier * 14, L, 2), { speed: [150, 380 + tier * 120], size: [3, 6 + tier * 1.5], life: [0.35, 0.6 + tier * 0.15], colors: mult ? [P.yellow, P.coral, P.paper] : cols, drag: 3.5, g: 400 });
  if (tier >= 2 || mult) ring(x, y, mult ? P.yellow : cols[0], 90 + tier * 30, 0.35, 10);
  if (tier >= 3 && L.motion) plane({ kind: 'wipe', color: P.coral, color2: P.yellow, dur: 0.4, alpha: 0.88 });
  sh(L, tier >= 3 ? 14 : tier >= 2 || mult ? 7 : 0, tier >= 3 ? 380 : 200);
  play(mult ? 'stamp' : tier >= 2 ? 'slamBig' : 'slam', tier);
  if (tier >= 2 || mult) vibrate(tier >= 3 ? [30, 30, 60] : 20);
}

export { play };
