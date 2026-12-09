// コイン・経験値・レベル・実績。ごほうびの元は暗記と対局だけ。
import { fx } from '../fx';
import type { RewardEvent, RewardResult } from './index';
import { ACHIEVEMENTS } from './achievements';
import { commit, current, draft, type MetaSave } from './store';

/** 次のレベルまでの経験値。ゆるやかに増える */
export function xpNeed(level: number): number {
  return 60 + 40 * level + 5 * level * level;
}
const levelBonus = (level: number) => 50 + 10 * level;

// ── 画面の端に出す小さな知らせ（実績・レベル） ──
export interface Toast {
  id: number;
  kind: 'achievement' | 'level' | 'daily';
  text: string;
  coins: number;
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
 * コインと経験値を足し、レベルと実績を確かめて保存する。
 * 実績のコインで次の実績が届くこともあるので、増えなくなるまで回す。
 */
export function settle(s: MetaSave, coins: number, xp: number, quiet = false): RewardResult {
  const res: RewardResult = { coins, xp, levelUp: null, achievements: [] };
  s.coins = Math.max(0, s.coins + coins);
  if (coins > 0) add(s, 'coinsEarned', coins);
  s.xp += xp;
  for (let guard = 0; guard < 20; guard++) {
    let changed = false;
    while (s.xp >= xpNeed(s.level)) {
      s.xp -= xpNeed(s.level);
      s.level += 1;
      res.levelUp = s.level;
      const bonus = levelBonus(s.level);
      s.coins += bonus;
      add(s, 'coinsEarned', bonus);
      res.coins += bonus;
      changed = true;
    }
    for (const a of ACHIEVEMENTS) {
      if (s.achievements.includes(a.id) || a.value(s) < a.goal) continue;
      s.achievements.push(a.id);
      s.coins += a.coins;
      add(s, 'coinsEarned', a.coins);
      res.coins += a.coins;
      res.achievements.push(a.name);
      if (!quiet) pushToast({ kind: 'achievement', text: a.name, coins: a.coins });
      changed = true;
    }
    if (!changed) break;
  }
  commit(s);
  if (res.levelUp) {
    pushToast({ kind: 'level', text: `レベル ${res.levelUp}`, coins: levelBonus(res.levelUp) });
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
      if (toast) pushToast({ kind: 'achievement', text: name, coins: 0 });
    }, 500 + i * 700),
  );
}

/** 出来事に応じてコイン・経験値・実績を与える。 */
export function reward(ev: RewardEvent): RewardResult {
  const s = draft();
  let coins = 0;
  let xp = 0;
  let loud = true;
  switch (ev.t) {
    case 'quiz': {
      loud = false; // 正解の演出は呼ぶ側が出すので、コインの粒は重ねない
      if (ev.ok) {
        s.counters.quizOk += 1;
        s.counters.bestStreak = Math.max(s.counters.bestStreak, ev.streak);
        coins = 5 + Math.min(5, Math.floor(ev.streak / 5));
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
      coins = Math.round(ev.total / 100) + [0, 10, 50, 300][Math.min(3, Math.max(0, ev.tier))];
      xp = 20 + Math.round(ev.total / 200) + 30 * Math.max(0, ev.tier);
      break;
    }
    case 'game': {
      s.counters.games += 1;
      if (ev.online) add(s, 'online');
      if (ev.rank === 1) add(s, 'firsts');
      const table = [100, 60, 40, 25];
      // 3 人戦などでは最下位を 25 に揃える
      const r = ev.rank >= ev.players ? 3 : Math.min(3, ev.rank - 1);
      coins = Math.round(table[r] * (ev.online ? 1.5 : 1));
      xp = 40 + 20 * (ev.players - ev.rank);
      break;
    }
    case 'drill': {
      s.counters.drills += 1;
      add(s, 'drillQ', ev.total);
      const perfect = ev.total >= 10 && ev.correct === ev.total;
      if (perfect) add(s, 'drillPerfect');
      coins = 2 * ev.correct + 10 + (perfect ? 30 : 0);
      xp = 4 * ev.correct + 10;
      break;
    }
    case 'stage':
    case 'review':
    case 'dojo':
      break;
    case 'daily': {
      const d = today();
      if (s.lastDaily === d) return { coins: 0, xp: 0, levelUp: null, achievements: [] };
      const y = new Date();
      y.setDate(y.getDate() - 1);
      s.loginStreak = s.lastDaily === today(y) ? s.loginStreak + 1 : 1;
      s.lastDaily = d;
      s.days += 1;
      s.bestLogin = Math.max(s.bestLogin, s.loginStreak);
      coins = 50 + 10 * Math.min(6, s.loginStreak - 1) + (s.loginStreak % 7 === 0 ? 200 : 0);
      xp = 20;
      pushToast({ kind: 'daily', text: `ログイン ${s.loginStreak} 日目`, coins });
      break;
    }
  }
  const res = settle(s, coins, xp);
  if (loud && res.coins > 0) fx('coin', { power: Math.min(1, 0.25 + res.coins / 400), text: `+${res.coins}` });
  return res;
}

export function canAfford(n: number): boolean {
  return current().coins >= n;
}
