// 経験値・レベル・実績と、スタンプの与え方。
// コインとガチャはやめた。スタンプが増えるのは「段階が上がった」「道場で定着が増えた」「箱」だけ。
import { fx } from '../fx';
import type { RewardEvent, RewardResult } from './index';
import { ACHIEVEMENTS } from './achievements';
import { commit, draft, earnStamps, type MetaSave } from './store';

/** 次のレベルまでの経験値。ゆるやかに増える */
export function xpNeed(level: number): number {
  return 60 + 40 * level + 5 * level * level;
}

/** 復習 何回で箱が 1 つたまるか */
export const REVIEWS_PER_CHEST = 20;
/** 道場の 1 回の同期で与える上限（初回は FIRST_CAP） */
export const DOJO_CAP = 200;
export const DOJO_FIRST_CAP = 100;

/** 段階が上がったときのスタンプ: 3 以下 1 個、4 で 2 個、5 で 3 個 */
export function stageStamps(to: number): number {
  return to >= 5 ? 3 : to === 4 ? 2 : 1;
}

/**
 * 道場の累計から、前回との差でスタンプを決める。記録する基準は最大値（減ってまた増えた分で稼げない）。
 * 初回は基準を覚えるだけで、定着 20 語ごとに 1 個（上限 100）。
 */
export function dojoStamps(s: MetaSave, reviewCorrect: number, firm: number): number {
  const rc = Math.max(0, Math.floor(Number(reviewCorrect) || 0));
  const fm = Math.max(0, Math.floor(Number(firm) || 0));
  const first = !s.ext.dojoSeen;
  const prevRc = s.ext.dojoRC ?? 0;
  const prevFm = s.ext.dojoFirm ?? 0;
  s.ext.dojoSeen = 1;
  s.ext.dojoRC = Math.max(prevRc, rc);
  s.ext.dojoFirm = Math.max(prevFm, fm);
  if (first) return Math.min(DOJO_FIRST_CAP, Math.floor(fm / 20));
  const fromReviews = Math.floor(Math.max(prevRc, rc) / 10) - Math.floor(prevRc / 10);
  const fromFirm = Math.max(0, fm - prevFm);
  return Math.min(DOJO_CAP, fromReviews + fromFirm);
}

// ── 画面の端に出す小さな知らせ（実績・レベル） ──
export interface Toast {
  id: number;
  kind: 'achievement' | 'level' | 'daily' | 'stamp' | 'chest';
  text: string;
  /** 増えたスタンプの数（0 なら出さない） */
  stamps: number;
}
let toasts: Toast[] = [];
let toastId = 0;
const toastListeners = new Set<() => void>();
export function pushToast(t: Omit<Toast, 'id'>): void {
  const toast = { ...t, id: ++toastId };
  toasts = [...toasts, toast].slice(-4);
  toastListeners.forEach((f) => f());
  setTimeout(() => {
    toasts = toasts.filter((x) => x !== toast);
    toastListeners.forEach((f) => f());
  }, 3600);
}
export const toastStore = {
  get: () => toasts,
  subscribe: (f: () => void) => {
    toastListeners.add(f);
    return () => toastListeners.delete(f);
  },
};

const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const add = (s: MetaSave, k: string, n = 1) => (s.ext[k] = (s.ext[k] ?? 0) + n);

/**
 * スタンプと経験値を足し、レベルと実績を確かめて保存する。
 * レベルと実績の報酬は無い（表示は「達成」だけ）。実績が別の実績を満たすことがあるので、増えなくなるまで回す。
 */
export function settle(s: MetaSave, stamps: number, xp: number, quiet = false): RewardResult {
  const res: RewardResult = { coins: 0, stamps, xp, levelUp: null, achievements: [] };
  earnStamps(s, stamps);
  s.xp += xp;
  for (let guard = 0; guard < 20; guard++) {
    let changed = false;
    while (s.xp >= xpNeed(s.level)) {
      s.xp -= xpNeed(s.level);
      s.level += 1;
      res.levelUp = s.level;
      changed = true;
    }
    for (const a of ACHIEVEMENTS) {
      if (s.achievements.includes(a.id) || a.value(s) < a.goal) continue;
      s.achievements.push(a.id);
      res.achievements.push(a.name);
      if (!quiet) pushToast({ kind: 'achievement', text: a.name, stamps: 0 });
      changed = true;
    }
    if (!changed) break;
  }
  commit(s);
  if (res.levelUp) {
    pushToast({ kind: 'level', text: `レベル ${res.levelUp}`, stamps: 0 });
    fx('levelup', { text: `Lv ${res.levelUp}` });
  }
  if (!quiet) announce(res.achievements);
  return res;
}

/** 実績の演出を少しずつずらして出す */
export function announce(names: string[], toast = false): void {
  names.forEach((name, i) =>
    setTimeout(() => {
      fx('achievement', { text: name });
      if (toast) pushToast({ kind: 'achievement', text: name, stamps: 0 });
    }, 500 + i * 700),
  );
}

/** 出来事に応じて経験値・記録・実績を与える。スタンプは stage / dojo / 箱だけ。 */
export function reward(ev: RewardEvent): RewardResult {
  const s = draft();
  let stamps = 0;
  let xp = 0;
  switch (ev.t) {
    case 'quiz': {
      if (ev.ok) {
        s.counters.quizOk += 1;
        s.counters.bestStreak = Math.max(s.counters.bestStreak, ev.streak);
        xp = 8 + Math.min(10, Math.floor(ev.streak / 2));
      } else {
        s.counters.quizNg += 1;
        xp = 2; // 間違えても挑んだ分は経験になる
      }
      break;
    }
    case 'round': {
      add(s, 'rounds');
      if (!ev.won) {
        xp = 5;
        break;
      }
      s.counters.wins += 1;
      for (const y of ev.yaku) if (['和了', 'ツモ', '門前', 'リーチ', '一発', '全問正解', '速攻', 'ダブルリーチ'].includes(y)) add(s, `y:${y}`);
      if (ev.tier >= 1) add(s, 'tier1');
      if (ev.tier >= 2) add(s, 'tier2');
      if (ev.tier >= 3) s.counters.yakuman += 1;
      if (ev.total > s.counters.bestTotal) {
        s.counters.bestTotal = ev.total;
        s.counters.bestYaku = ev.yaku.filter((y) => y !== '和了').slice(0, 3).join('・');
      }
      xp = 20 + Math.round(ev.total / 200) + 30 * Math.max(0, ev.tier);
      break;
    }
    case 'game': {
      s.counters.games += 1;
      if (ev.online) add(s, 'online');
      if (ev.rank === 1) add(s, 'firsts');
      xp = 40 + 20 * (ev.players - ev.rank);
      break;
    }
    case 'drill': {
      s.counters.drills += 1;
      add(s, 'drillQ', ev.total);
      if (ev.total >= 10 && ev.correct === ev.total) add(s, 'drillPerfect');
      xp = 4 * ev.correct + 10;
      break;
    }
    case 'stage': {
      if (!(ev.to > ev.from)) break;
      stamps = stageStamps(ev.to);
      add(s, 'stageUps');
      if (ev.to >= 5) add(s, 'stage5');
      xp = 3;
      break;
    }
    case 'review': {
      add(s, 'reviews');
      // 箱の累計は復習の回数から決める（端末を合成しても数が狂わない）
      const chests = Math.floor((s.ext.reviews ?? 0) / REVIEWS_PER_CHEST);
      if (chests > (s.ext.chests ?? 0)) {
        s.ext.chests = chests;
        pushToast({ kind: 'chest', text: '箱がたまった', stamps: 0 });
      }
      break;
    }
    case 'dojo': {
      stamps = dojoStamps(s, ev.reviewCorrect, ev.firm);
      if (stamps > 0) pushToast({ kind: 'stamp', text: '単語道場の成果', stamps });
      break;
    }
    case 'daily': {
      const d = today();
      if (s.lastDaily === d) return { coins: 0, stamps: 0, xp: 0, levelUp: null, achievements: [] };
      const y = new Date();
      y.setDate(y.getDate() - 1);
      s.loginStreak = s.lastDaily === today(y) ? s.loginStreak + 1 : 1;
      s.lastDaily = d;
      s.days += 1;
      s.bestLogin = Math.max(s.bestLogin, s.loginStreak);
      xp = 20;
      pushToast({ kind: 'daily', text: `ログイン ${s.loginStreak} 日目`, stamps: 0 });
      break;
    }
  }
  const res = settle(s, stamps, xp);
  // 段階上げのスタンプは解答の演出と重なるので粒は出さない（数字が弾むだけ）
  if (ev.t === 'dojo' && stamps > 0) fx('coin', { power: Math.min(1, 0.3 + stamps / 60), text: `+${stamps}` });
  return res;
}
