// 全画面 canvas 1 枚の粒・色の面・画面の揺れ。React に依存しない。
// 粒は使い回し（GC を起こさない）、何も無いときは描画ループを止める。

export const MAX_PARTICLES = 600;

/** 粒の形 */
export const Shape = {
  Tri: 0, Square: 1, Hex: 2, Ring: 3, Confetti: 4, Star: 5, Coin: 6, Diamond: 7, Text: 8,
} as const;
export type Shape = (typeof Shape)[keyof typeof Shape];

export interface Particle {
  x: number; y: number; vx: number; vy: number;
  g: number; drag: number;
  rot: number; vr: number;
  size: number; gs: number;
  life: number; age: number;
  color: string; color2: string;
  shape: Shape;
  wob: number; wobV: number;
  /** 床の高さ（コイン用）。0 は床なし */
  floor: number;
  text: string;
  delay: number;
}

/** 画面を覆う色の面 */
export interface Plane {
  kind: 'wipe' | 'fill' | 'rays' | 'stripes';
  color: string; color2: string;
  t: number; dur: number; delay: number;
  x: number; y: number; dir: number;
  alpha: number;
}

/** 一定時間、毎フレーム粒を出し続けるもの（紙吹雪の雨など） */
export interface Emitter {
  t: number; dur: number; delay: number;
  rate: number; acc: number;
  spawn: (p: Particle, w: number, h: number) => void;
}

const live: Particle[] = [];
const pool: Particle[] = [];
const planes: Plane[] = [];
const emitters: Emitter[] = [];

let canvas: HTMLCanvasElement | null = null;
let ctx: CanvasRenderingContext2D | null = null;
let dpr = 1;
let W = 0;
let H = 0;
let raf = 0;
let last = 0;
// 遅い端末では canvas の解像度を下げる（塗る画素の量が一番効く）
let dprCap = 2;
let slow = 0;

// 輪とコインの単位円。setTransform で拡大・回転して塗る。
const paths = typeof Path2D === 'undefined' ? null : makePaths();

function makePaths() {
  const circ = new Path2D();
  circ.arc(0, 0, 1, 0, Math.PI * 2);
  const inner = new Path2D();
  inner.arc(0, 0, 0.62, 0, Math.PI * 2);
  return { circ, inner };
}

function now(): number {
  return performance.now();
}

/** FxLayer の canvas を登録する（null で外す）。 */
export function attach(el: HTMLCanvasElement | null): void {
  if (canvas && canvas !== el) window.removeEventListener('resize', resize);
  canvas = el;
  ctx = el ? el.getContext('2d') : null;
  if (el) {
    window.addEventListener('resize', resize);
    resize();
    if (live.length || planes.length || emitters.length) kick();
  } else {
    cancelAnimationFrame(raf);
    raf = 0;
    live.length = 0;
    planes.length = 0;
    emitters.length = 0;
  }
}

export function attached(): boolean {
  return ctx !== null;
}

function resize(): void {
  if (!canvas) return;
  // 細かすぎる画面は 2 倍で止める（粒の塗りの量を抑える）
  dpr = Math.min(dprCap, window.devicePixelRatio || 1);
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
}

export function size(): { w: number; h: number } {
  return { w: W || window.innerWidth, h: H || window.innerHeight };
}

export function count(): number {
  return live.length;
}

let cost = 0;
/** 1 フレームの更新 + 描画にかかった時間（ms、移動平均）。確認用 */
export function frameCost(): number {
  return cost;
}

/** 粒を 1 つ取り出して既定値で埋める。上限なら null。 */
export function particle(): Particle | null {
  if (!ctx || live.length >= MAX_PARTICLES) return null;
  const p = pool.pop() ?? ({} as Particle);
  p.x = 0; p.y = 0; p.vx = 0; p.vy = 0; p.g = 900; p.drag = 0.6;
  p.rot = Math.random() * Math.PI * 2; p.vr = 0;
  p.size = 8; p.gs = 0; p.life = 1; p.age = 0;
  p.color = '#fff'; p.color2 = ''; p.shape = Shape.Square;
  p.wob = Math.random() * 6.28; p.wobV = 0; p.floor = 0; p.text = ''; p.delay = 0;
  live.push(p);
  kick();
  return p;
}

export function plane(pl: Partial<Plane> & Pick<Plane, 'kind' | 'color'>): void {
  if (!ctx) return;
  planes.push({ color2: pl.color, t: 0, dur: 0.4, delay: 0, x: W / 2, y: H / 2, dir: 1, alpha: 1, ...pl });
  kick();
}

export function emitter(e: Omit<Emitter, 't' | 'acc'>): void {
  if (!ctx) return;
  emitters.push({ ...e, t: 0, acc: 0 });
  kick();
}

function kick(): void {
  if (raf || !ctx) return;
  last = now();
  raf = requestAnimationFrame(frame);
}

function frame(): void {
  const t = now();
  const gap = t - last;
  // タブ復帰などの大きな飛びは 1/30 秒として扱う
  const dt = Math.min(1 / 30, gap / 1000);
  adapt(gap);
  last = t;
  update(dt);
  draw();
  cost = cost * 0.9 + (now() - t) * 0.1;
  if (live.length || planes.length || emitters.length) raf = requestAnimationFrame(frame);
  else {
    raf = 0;
    ctx?.setTransform(1, 0, 0, 1, 0, 0);
    ctx?.clearRect(0, 0, canvas?.width ?? 0, canvas?.height ?? 0);
  }
}

function adapt(gap: number): void {
  if (live.length < 150 || dprCap <= 1 || gap > 200) return;
  slow = gap > 21 ? slow + 1 : Math.max(0, slow - 1);
  if (slow > 20) {
    slow = 0;
    dprCap = Math.max(1, dprCap - 0.5);
    resize();
  }
}

function update(dt: number): void {
  for (let i = emitters.length - 1; i >= 0; i--) {
    const e = emitters[i];
    if (e.delay > 0) { e.delay -= dt; continue; }
    e.t += dt;
    e.acc += e.rate * dt;
    while (e.acc >= 1) {
      e.acc -= 1;
      const p = particle();
      if (!p) { e.acc = 0; break; }
      e.spawn(p, W, H);
    }
    if (e.t >= e.dur) emitters.splice(i, 1);
  }
  for (let i = planes.length - 1; i >= 0; i--) {
    const pl = planes[i];
    if (pl.delay > 0) { pl.delay -= dt; continue; }
    pl.t += dt;
    if (pl.t >= pl.dur) planes.splice(i, 1);
  }
  let n = live.length;
  for (let i = n - 1; i >= 0; i--) {
    const p = live[i];
    if (p.delay > 0) { p.delay -= dt; continue; }
    p.age += dt;
    if (p.age >= p.life) {
      // 末尾と入れ替えて捨てる（順番は気にしない）
      live[i] = live[n - 1];
      live.pop();
      pool.push(p);
      n--;
      continue;
    }
    const k = Math.exp(-p.drag * dt);
    p.vx *= k;
    p.vy = p.vy * k + p.g * dt;
    if (p.shape === Shape.Confetti) {
      // ひらひら: 横に揺れながら、落ちる速さに上限
      p.wob += p.wobV * dt;
      p.vx += Math.sin(p.wob) * 260 * dt;
      if (p.vy > 170) p.vy = 170;
    } else if (p.wobV) p.wob += p.wobV * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rot += p.vr * dt;
    p.size += p.gs * dt;
    if (p.floor && p.y > p.floor && p.vy > 0) {
      p.y = p.floor;
      p.vy *= -0.55;
      p.vx *= 0.7;
      if (p.vy > -60) p.vy = 0;
    }
  }
}

// 多角形の粒は色ごとに 1 本のパスにまとめて 1 回で塗る（fill の回数を減らす）
const VERTS: (number[] | null)[] = (() => {
  const poly = (n: number, r0: number, r1 = r0, off = -Math.PI / 2) => {
    const v: number[] = [];
    const k = r0 === r1 ? n : n * 2;
    for (let i = 0; i < k; i++) {
      const a = off + (i / k) * Math.PI * 2;
      const r = i % 2 === 0 ? r0 : r1;
      v.push(Math.cos(a) * r, Math.sin(a) * r);
    }
    return v;
  };
  const v: (number[] | null)[] = [];
  v[Shape.Tri] = poly(3, 1.1);
  v[Shape.Square] = [-0.85, -0.85, 0.85, -0.85, 0.85, 0.85, -0.85, 0.85];
  v[Shape.Hex] = poly(6, 1);
  v[Shape.Star] = poly(5, 1.15, 0.5);
  v[Shape.Diamond] = poly(4, 1, 1, 0);
  v[Shape.Confetti] = [-1, -0.5, 1, -0.5, 1, 0.5, -1, 0.5];
  v[Shape.Ring] = null;
  v[Shape.Coin] = null;
  v[Shape.Text] = null;
  return v;
})();
const buckets = new Map<string, Particle[]>();
const extra: Particle[] = [];

function draw(): void {
  const c = ctx;
  if (!c || !paths) return;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, W * dpr, H * dpr);
  for (const pl of planes) if (pl.delay <= 0) drawPlane(c, pl);
  if (buckets.size > 48) buckets.clear();
  for (const p of live) {
    if (p.delay > 0) continue;
    if (VERTS[p.shape]) {
      let b = buckets.get(p.color);
      if (!b) buckets.set(p.color, (b = []));
      b.push(p);
    } else extra.push(p);
  }
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  for (const [color, list] of buckets) {
    if (!list.length) continue;
    c.fillStyle = color;
    c.beginPath();
    for (const p of list) {
      // 寿命の最後の 0.25 秒で縮んで消える（透明にはしない）
      const rest = p.life - p.age;
      const s = p.size * (rest < 0.25 ? rest / 0.25 : 1);
      if (s <= 0.2) continue;
      const cos = Math.cos(p.rot);
      const sin = Math.sin(p.rot);
      const sy = p.shape === Shape.Confetti ? s * Math.cos(p.wob * 1.7) : s;
      const a = s * cos, b = s * sin, cc = -sy * sin, d = sy * cos;
      const v = VERTS[p.shape]!;
      c.moveTo(p.x + a * v[0] + cc * v[1], p.y + b * v[0] + d * v[1]);
      for (let i = 2; i < v.length; i += 2) c.lineTo(p.x + a * v[i] + cc * v[i + 1], p.y + b * v[i] + d * v[i + 1]);
      c.closePath();
    }
    c.fill();
    list.length = 0;
  }
  for (const p of extra) {
    const rest = p.life - p.age;
    const s = p.size * (rest < 0.25 ? rest / 0.25 : 1);
    if (s <= 0.2) continue;
    if (p.shape === Shape.Text) { drawText(c, p, s); continue; }
    const cos = Math.cos(p.rot);
    const sin = Math.sin(p.rot);
    const sx = p.shape === Shape.Coin ? s * Math.cos(p.wob) : s;
    c.setTransform(dpr * sx * cos, dpr * sx * sin, -dpr * s * sin, dpr * s * cos, dpr * p.x, dpr * p.y);
    if (p.shape === Shape.Ring) {
      // 太さは時間とともに細る
      c.strokeStyle = p.color;
      c.lineWidth = Math.max(0.02, (p.wobV || 0.3) * (1 - p.age / p.life));
      c.stroke(paths.circ);
    } else {
      c.fillStyle = p.color2 || '#c5901a';
      c.fill(paths.circ);
      c.fillStyle = p.color;
      c.fill(paths.inner);
    }
  }
  extra.length = 0;
}

function drawText(c: CanvasRenderingContext2D, p: Particle, s: number): void {
  // 文字は回さず、大きさだけ（s は字の高さ）
  const pop = p.age < 0.12 ? 1 + (1 - p.age / 0.12) * 0.9 : 1;
  c.setTransform(dpr * pop, 0, 0, dpr * pop, dpr * p.x, dpr * p.y);
  c.font = `800 ${Math.round(s)}px 'M PLUS Rounded 1c', system-ui, sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  c.lineWidth = Math.max(4, s * 0.22);
  c.strokeStyle = p.color2 || '#27304d';
  const d = Math.max(3, s * 0.1);
  c.fillStyle = p.color2 || '#27304d';
  c.strokeText(p.text, 0, d);
  c.fillText(p.text, 0, d);
  c.strokeText(p.text, 0, 0);
  c.fillStyle = p.color;
  c.fillText(p.text, 0, 0);
}

function drawPlane(c: CanvasRenderingContext2D, pl: Plane): void {
  const k = pl.t / pl.dur;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.globalAlpha = pl.alpha;
  const diag = Math.hypot(W, H);
  switch (pl.kind) {
    case 'wipe': {
      // 斜めの帯が画面を横切る。速く入って速く抜ける。
      const e = ease(k);
      const bw = diag * 0.55;
      const x0 = pl.dir > 0 ? -bw - H * 0.4 + (W + bw + H * 0.8) * e : W + H * 0.4 - (W + bw + H * 0.8) * e;
      c.fillStyle = pl.color;
      skew(c, x0, bw);
      c.fillStyle = pl.color2;
      skew(c, x0 + (pl.dir > 0 ? -bw * 0.22 : bw * 1.02), bw * 0.2);
      break;
    }
    case 'fill': {
      // 2 色の斜め分割の面が斜めに入って全面を塗り、斜めに抜ける（点滅にしない）
      const span = W + H * 0.5;
      const r = k < 0.3 ? ease(k / 0.3) * span : span;
      const l = k > 0.65 ? ease((k - 0.65) / 0.35) * span : 0;
      const band = (a: number, b: number, col: string) => {
        if (b <= a) return;
        c.fillStyle = col;
        c.beginPath();
        c.moveTo(a, 0);
        c.lineTo(b, 0);
        c.lineTo(b - H * 0.5, H);
        c.lineTo(a - H * 0.5, H);
        c.closePath();
        c.fill();
      };
      const split = span * 0.56;
      band(l, Math.min(r, split), pl.color);
      band(Math.max(l, split), r, pl.color2);
      break;
    }
    case 'rays': {
      // 中心から放射する三角（日の出の旗）。広がりながら回る。
      const grow = Math.min(1, k * 4);
      const out = k > 0.75 ? 1 - (k - 0.75) / 0.25 : 1;
      const r = diag * grow;
      const n = 14;
      const a0 = pl.t * 0.6 * pl.dir;
      const half = (Math.PI / n) * 0.5 * out;
      c.fillStyle = pl.color;
      c.beginPath();
      for (let i = 0; i < n; i++) {
        const a = a0 + (i / n) * Math.PI * 2;
        c.moveTo(pl.x, pl.y);
        c.lineTo(pl.x + Math.cos(a - half) * r, pl.y + Math.sin(a - half) * r);
        c.lineTo(pl.x + Math.cos(a + half) * r, pl.y + Math.sin(a + half) * r);
        c.closePath();
      }
      c.fill();
      break;
    }
    case 'stripes': {
      // 太い斜線が流れる（速度線）
      const e = Math.min(1, k * 3);
      const out = k > 0.7 ? (k - 0.7) / 0.3 : 0;
      const gap = 120;
      const off = (pl.t * 900 * pl.dir) % gap;
      c.fillStyle = pl.color;
      const th = 34 * e * (1 - out);
      for (let x = -H - gap; x < W + gap; x += gap) {
        const xx = x + off;
        c.beginPath();
        c.moveTo(xx, H);
        c.lineTo(xx + th, H);
        c.lineTo(xx + th + H * 0.6, 0);
        c.lineTo(xx + H * 0.6, 0);
        c.closePath();
        c.fill();
      }
      break;
    }
  }
  c.globalAlpha = 1;
}

function skew(c: CanvasRenderingContext2D, x: number, w: number): void {
  const lean = H * 0.4;
  c.beginPath();
  c.moveTo(x + lean, 0);
  c.lineTo(x + lean + w, 0);
  c.lineTo(x + w, H);
  c.lineTo(x, H);
  c.closePath();
  c.fill();
}

function ease(k: number): number {
  return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
}

/** 画面を揺らす。#root に一瞬クラスを付ける。 */
export function shake(px: number, ms: number): void {
  const root = document.getElementById('root');
  if (!root || px <= 0) return;
  // スクロール中の画面で translate を使うと fixed の子がずれるので、位置ずらしにする
  const scrolled = (document.scrollingElement?.scrollTop ?? 0) > 0;
  const cls = scrolled ? 'fx-shake-rel' : 'fx-shake';
  root.classList.remove('fx-shake', 'fx-shake-rel');
  root.style.setProperty('--fxA', `${px}px`);
  root.style.setProperty('--fxD', `${ms}ms`);
  void root.offsetWidth;
  root.classList.add(cls);
  window.clearTimeout(shakeTimer);
  shakeTimer = window.setTimeout(() => root.classList.remove(cls), ms + 30);
}
let shakeTimer = 0;
