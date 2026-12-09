// 息抜きが勉強と睡眠を削らないための歯止め。1 日の対局数を数え、夜は新しい対局を止める。
import { getPrefs } from './settings';

const KEY = 'majicpie.play.v1';
const day = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

interface Play {
  day: string;
  games: number;
}

function load(): Play {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Play | null;
    if (raw && raw.day === day()) return raw;
  } catch {
    // 読めなければ 0 から
  }
  return { day: day(), games: 0 };
}

export function gamesToday(): number {
  return load().games;
}

/** 対局を 1 つ始めた */
export function countGame(): void {
  const p = load();
  p.games += 1;
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    // 保存できなくてもよい
  }
}

/** 23 時から 5 時 */
export function isNight(d = new Date()): boolean {
  const h = d.getHours();
  return h >= 23 || h < 5;
}

/** 新しい対局を止める理由。止めないなら null */
export function playBlock(now = new Date()): { kind: 'night' | 'limit'; title: string; text: string } | null {
  const prefs = getPrefs();
  if (prefs.nightStop && isNight(now))
    return { kind: 'night', title: 'もう寝ろ', text: '23 時を過ぎた。記憶は寝ている間に固まる。対局は明日。今日まちがえた牌は、朝いちばんの特訓に回る。' };
  if (prefs.dailyGames > 0 && gamesToday() >= prefs.dailyGames)
    return { kind: 'limit', title: '今日の対局はここまで', text: `1 日 ${prefs.dailyGames} 局まで。続きは特訓か単語道場で。上限は設定で変えられる。` };
  return null;
}
