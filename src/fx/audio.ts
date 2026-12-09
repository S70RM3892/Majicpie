// 効果音: 発振器とノイズだけで合成する（音のファイルは使わない）。
// 自動再生の制限があるので、最初のユーザー操作まで AudioContext を作らない。
import { getPrefs } from '../settings';

export type Sfx =
  | 'draw' | 'discard' | 'select'
  | 'correct' | 'wrong' | 'combo'
  | 'pon' | 'riichi' | 'tenpai'
  | 'win' | 'bigwin' | 'yakuman' | 'lose' | 'drawGame'
  | 'coin' | 'levelup' | 'achievement'
  | 'gachaN' | 'gachaR' | 'gachaSR' | 'gachaSSR'
  | 'fever'
  | 'tick' | 'stop' | 'slam' | 'slamBig' | 'stamp';

let ac: AudioContext | null = null;
let out: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;

function unlock(): void {
  if (ac) {
    if (ac.state === 'suspended') void ac.resume();
    return;
  }
  try {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    ac = new Ctor();
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -10;
    comp.ratio.value = 6;
    out = ac.createGain();
    out.connect(comp).connect(ac.destination);
  } catch {
    ac = null;
  }
}

if (typeof window !== 'undefined') {
  for (const ev of ['pointerdown', 'keydown', 'touchend'] as const) window.addEventListener(ev, unlock, { capture: true, passive: true });
}

/** 鳴らす。音量 0、または操作前なら何もしない。 */
export function play(name: Sfx, n = 0): void {
  const vol = getPrefs().sound;
  if (!ac || !out || vol <= 0) return;
  if (ac.state === 'suspended') void ac.resume();
  out.gain.value = vol * 0.9;
  try {
    render(ac, out, ac.currentTime + 0.01, name, n);
  } catch {
    // 古いブラウザで音が鳴らなくても遊べる
  }
}

/** ガチャなどの「溜め」。seconds 秒かけて上がっていく。 */
export function playCharge(seconds: number): void {
  const vol = getPrefs().sound;
  if (!ac || !out || vol <= 0) return;
  out.gain.value = vol * 0.9;
  try {
    charge(new Voice(ac, out), ac.currentTime + 0.01, seconds);
  } catch {
    // 鳴らなくてもよい
  }
}

const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

/** 1 回分の音を組み立てる道具。 */
class Voice {
  constructor(readonly ac: BaseAudioContext, readonly dest: AudioNode) {}

  tone(type: OscillatorType, f0: number, t: number, dur: number, vol: number, f1 = 0, attack = 0.004): void {
    const o = this.ac.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = this.ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.dest);
    o.start(t);
    o.stop(t + dur + 0.03);
  }

  /** 音符（midi 番号）。矩形 + 三角で少し厚みを出す */
  note(m: number, t: number, dur: number, vol = 0.16, type: OscillatorType = 'square'): void {
    this.tone(type, hz(m), t, dur, vol * 0.55, 0, 0.006);
    this.tone('triangle', hz(m), t, dur * 1.1, vol, 0, 0.006);
  }

  noise(t: number, dur: number, vol: number, type: BiquadFilterType, f0: number, f1 = 0, q = 1): void {
    const src = this.ac.createBufferSource();
    src.buffer = noise(this.ac);
    const f = this.ac.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = this.ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.dest);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.03);
  }

  kick(t: number, vol = 0.6, f0 = 150): void {
    this.tone('sine', f0, t, 0.22, vol, 42, 0.002);
  }

  hat(t: number, vol = 0.08): void {
    this.noise(t, 0.04, vol, 'highpass', 7000);
  }

  snare(t: number, vol = 0.22): void {
    this.noise(t, 0.14, vol, 'bandpass', 1800, 900, 0.7);
    this.tone('triangle', 200, t, 0.08, vol * 0.6, 140);
  }

  /** 持続する和音（のこぎり波を低域で丸める） */
  pad(ms: number[], t: number, dur: number, vol = 0.07): void {
    const f = this.ac.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(600, t);
    f.frequency.linearRampToValueAtTime(2400, t + dur * 0.4);
    f.connect(this.dest);
    for (const m of ms) {
      for (const det of [-6, 6]) {
        const o = this.ac.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = hz(m);
        o.detune.value = det;
        const g = this.ac.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(vol, t + 0.05);
        g.gain.setValueAtTime(vol, t + dur * 0.6);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g).connect(f);
        o.start(t);
        o.stop(t + dur + 0.03);
      }
    }
  }

  /** 旋律: [midi, 拍数] の列。beat 秒/拍 */
  melody(seq: [number, number][], t: number, beat: number, vol = 0.16, type: OscillatorType = 'square'): number {
    for (const [m, b] of seq) {
      if (m > 0) this.note(m, t, Math.max(0.08, b * beat * 0.95), vol, type);
      t += b * beat;
    }
    return t;
  }

  sparkle(t: number, base: number, n: number, step = 0.04, vol = 0.07): void {
    const scale = [0, 4, 7, 11, 12, 16, 19, 24];
    for (let i = 0; i < n; i++) this.tone('sine', hz(base + scale[i % scale.length] + 12 * Math.floor(i / scale.length)), t + i * step, 0.25, vol);
  }
}

function noise(c: BaseAudioContext): AudioBuffer {
  if (noiseBuf && noiseBuf.sampleRate === c.sampleRate) return noiseBuf;
  const b = c.createBuffer(1, c.sampleRate, c.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  noiseBuf = b;
  return b;
}

function charge(v: Voice, t: number, sec: number): void {
  v.noise(t, sec, 0.12, 'bandpass', 300, 5000, 4);
  v.tone('sawtooth', 110, t, sec, 0.05, 880, sec * 0.8);
  v.tone('square', 220, t, sec, 0.03, 1760, sec * 0.8);
}

/** n: correct / combo の連続数（音程を上げる）。テストから OfflineAudioContext で呼べるように公開する。 */
export function render(c: BaseAudioContext, dest: AudioNode, t: number, name: Sfx, n = 0): void {
  const v = new Voice(c, dest);
  const up = Math.min(12, Math.max(0, n - 1));
  switch (name) {
    case 'draw':
      v.noise(t, 0.03, 0.12, 'highpass', 3500);
      v.tone('sine', 1800, t, 0.04, 0.05, 1400);
      break;
    case 'discard':
      // 牌を置く「カチ」: 硬い板の高い打音 + 短い胴鳴り
      v.noise(t, 0.035, 0.3, 'bandpass', 2600, 0, 2);
      v.tone('triangle', 1050, t, 0.05, 0.16, 700);
      v.tone('sine', 300, t, 0.06, 0.12, 180);
      break;
    case 'select':
      v.tone('sine', 1250, t, 0.05, 0.08, 1500);
      break;
    case 'correct':
      v.note(76 + up, t, 0.09, 0.14);
      v.note(83 + up, t + 0.075, 0.22, 0.15);
      v.tone('sine', hz(95 + up), t + 0.075, 0.25, 0.04);
      break;
    case 'combo': {
      const b = 72 + up;
      v.melody([[b, 1], [b + 4, 1], [b + 7, 1], [b + 12, 3]], t, 0.05, 0.13);
      v.sparkle(t + 0.15, b + 12, 4, 0.035, 0.05);
      break;
    }
    case 'wrong':
      // 低い「ブッ」
      v.tone('square', 130, t, 0.2, 0.16, 85);
      v.tone('sawtooth', 65, t, 0.22, 0.12, 50);
      v.noise(t, 0.08, 0.1, 'lowpass', 500);
      break;
    case 'pon':
      v.kick(t, 0.7, 170);
      v.noise(t, 0.12, 0.3, 'lowpass', 2400, 300);
      v.note(67, t + 0.02, 0.1, 0.1);
      v.note(74, t + 0.07, 0.16, 0.12);
      break;
    case 'riichi':
      // 一打 → 持続音
      v.kick(t, 0.8, 140);
      v.noise(t, 0.25, 0.3, 'lowpass', 4000, 200);
      v.pad([57, 64, 69], t + 0.05, 1.2, 0.05);
      v.tone('square', hz(81), t + 0.05, 0.9, 0.05, hz(82), 0.02);
      break;
    case 'tenpai':
      v.note(79, t, 0.12, 0.12, 'triangle');
      v.note(86, t + 0.1, 0.35, 0.14, 'triangle');
      v.sparkle(t + 0.18, 84, 5, 0.035, 0.05);
      break;
    case 'win': {
      v.kick(t);
      const e = v.melody([[72, 1], [76, 1], [79, 1], [84, 4]], t, 0.085, 0.16);
      v.pad([60, 64, 67, 72], t + 0.25, 0.8, 0.045);
      v.snare(t + 0.255);
      v.sparkle(e - 0.15, 84, 6);
      break;
    }
    case 'bigwin': {
      v.kick(t, 0.8);
      v.snare(t + 0.02);
      const e = v.melody([[67, 1], [72, 1], [76, 1], [79, 1], [84, 2], [79, 1], [84, 1], [88, 6]], t, 0.085, 0.16);
      for (let i = 0; i < 6; i++) v.kick(t + i * 0.17, 0.4);
      v.pad([60, 64, 67, 72], t + 0.5, 1.4, 0.05);
      v.sparkle(e - 0.35, 84, 10, 0.035);
      break;
    }
    case 'yakuman': {
      // 長い旋律（約 3.5 秒）: 溜め → 主題 → 終止
      const beat = 0.12;
      v.noise(t, 0.6, 0.12, 'bandpass', 400, 6000, 3);
      v.kick(t + 0.6, 0.9, 120);
      const mel: [number, number][] = [
        [67, 1], [67, 1], [67, 1], [72, 3],
        [70, 1], [72, 1], [74, 1], [76, 3],
        [79, 1], [77, 1], [76, 1], [74, 1], [76, 1], [79, 1],
        [84, 8],
      ];
      const e = v.melody(mel, t + 0.6, beat, 0.15);
      // 低音と和音
      const bass: [number, number][] = [[48, 6], [53, 6], [55, 6], [48, 8]];
      v.melody(bass, t + 0.6, beat, 0.12, 'triangle');
      v.pad([60, 64, 67], t + 0.6, 6 * beat, 0.035);
      v.pad([65, 69, 72], t + 0.6 + 6 * beat, 6 * beat, 0.035);
      v.pad([67, 71, 74], t + 0.6 + 12 * beat, 6 * beat, 0.035);
      v.pad([60, 64, 67, 72], t + 0.6 + 18 * beat, 8 * beat, 0.05);
      for (let i = 0; i < 26; i += 2) v.kick(t + 0.6 + i * beat, 0.35);
      for (let i = 1; i < 26; i += 2) v.hat(t + 0.6 + i * beat);
      v.snare(t + 0.6 + 18 * beat, 0.3);
      v.sparkle(e - 0.9, 84, 14, 0.045);
      break;
    }
    case 'lose':
      v.melody([[67, 2], [63, 2], [60, 5]], t, 0.13, 0.12, 'triangle');
      break;
    case 'drawGame':
      v.melody([[69, 2], [64, 4]], t, 0.12, 0.11, 'triangle');
      break;
    case 'coin':
      // 「チャリン」
      v.tone('square', hz(83), t, 0.07, 0.08);
      v.tone('square', hz(88), t + 0.065, 0.4, 0.08);
      v.tone('sine', hz(100), t + 0.065, 0.3, 0.04);
      break;
    case 'levelup': {
      const e = v.melody([[60, 1], [64, 1], [67, 1], [72, 1], [76, 1], [79, 1], [84, 6]], t, 0.05, 0.13);
      v.pad([72, 76, 79], e - 0.3, 0.6, 0.045);
      v.snare(e - 0.3, 0.15);
      break;
    }
    case 'achievement':
      v.tone('sine', hz(88), t, 0.6, 0.12);
      v.tone('sine', hz(88) * 2.76, t, 0.25, 0.03);
      v.tone('sine', hz(95), t + 0.12, 0.8, 0.12);
      v.tone('sine', hz(95) * 2.76, t + 0.12, 0.3, 0.03);
      v.note(76, t + 0.12, 0.3, 0.08, 'triangle');
      break;
    case 'gachaN':
      v.noise(t, 0.08, 0.3, 'bandpass', 1500, 400, 1);
      v.note(72, t + 0.03, 0.25, 0.12, 'triangle');
      break;
    case 'gachaR':
      v.noise(t, 0.12, 0.35, 'bandpass', 2000, 300, 1);
      v.kick(t, 0.4);
      v.melody([[74, 1], [79, 3]], t + 0.03, 0.07, 0.13);
      break;
    case 'gachaSR':
      v.noise(t, 0.2, 0.4, 'lowpass', 5000, 200);
      v.kick(t, 0.6);
      v.melody([[72, 1], [76, 1], [79, 1], [84, 4]], t + 0.03, 0.06, 0.14);
      v.sparkle(t + 0.25, 84, 6);
      break;
    case 'gachaSSR': {
      v.kick(t, 0.9, 120);
      v.noise(t, 0.5, 0.45, 'lowpass', 6000, 150);
      const e = v.melody([[72, 1], [76, 1], [79, 1], [84, 2], [79, 1], [84, 1], [88, 2], [91, 6]], t + 0.05, 0.07, 0.15);
      v.pad([60, 67, 72, 76], t + 0.05, 1.6, 0.05);
      v.sparkle(e - 0.4, 84, 12, 0.04);
      break;
    }
    case 'fever': {
      const b = 0.07;
      for (let r = 0; r < 2; r++) {
        const s = t + r * 16 * b;
        v.melody([[72, 1], [76, 1], [79, 1], [84, 1], [79, 1], [76, 1], [72, 1], [76, 1]].map(([m, l]) => [m + r * 5, l] as [number, number]), s, b, 0.11);
        for (let i = 0; i < 16; i += 2) v.kick(s + i * b, 0.35);
        for (let i = 1; i < 16; i += 2) v.hat(s + i * b);
      }
      v.snare(t + 30 * b);
      v.note(91, t + 32 * b, 0.5, 0.14);
      break;
    }
    case 'tick':
      v.noise(t, 0.015, 0.08, 'highpass', 5000);
      break;
    case 'stop':
      v.tone('square', 900, t, 0.05, 0.08, 600);
      v.noise(t, 0.03, 0.15, 'bandpass', 2500, 0, 2);
      break;
    case 'slam':
      v.kick(t, 0.45, 180);
      v.noise(t, 0.06, 0.18, 'bandpass', 3000, 0, 1);
      break;
    case 'slamBig':
      v.kick(t, 0.85, 130);
      v.noise(t, 0.3, 0.35, 'lowpass', 5000, 200);
      v.note(84 + Math.min(n, 3) * 2, t, 0.3, 0.12);
      break;
    case 'stamp':
      v.kick(t, 0.7, 200);
      v.noise(t, 0.1, 0.3, 'bandpass', 1200, 0, 1);
      v.note(91, t + 0.02, 0.25, 0.1);
      break;
  }
}
