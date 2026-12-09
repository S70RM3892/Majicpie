// 実績の一覧。値を返す関数と目標で、達成と「進み具合」を同じ式で出す。
// 第 3 版から実績の報酬は無い（coins は常に 0。型は残す）。
import { BY_ID, SKINS, SLOTS, DEFAULTS } from './skins';
import type { MetaSave } from './store';

export type AchCategory = '暗記' | '定着' | '対局' | '役' | '特訓' | 'ログイン' | '収集' | '育成';

export interface Achievement {
  id: string;
  name: string;
  desc: string;
  cat: AchCategory;
  /** 第 3 版から常に 0 */
  coins: number;
  goal: number;
  value: (s: MetaSave) => number;
}

const ext = (k: string) => (s: MetaSave) => s.ext[k] ?? 0;
const ctr = (k: keyof MetaSave['counters']) => (s: MetaSave) => Number(s.counters[k]) || 0;
const ownedRate = (s: MetaSave) => Math.floor((s.owned.length / SKINS.length) * 100);

const list: Achievement[] = [];
/** 段階つきの実績をまとめて作る（最後の引数は昔のコインの額。今は使わない） */
function steps(id: string, cat: AchCategory, value: Achievement['value'], goals: number[], name: (g: number, i: number) => string, desc: (g: number) => string, _old?: number[]) {
  goals.forEach((g, i) => list.push({ id: `${id}.${g}`, cat, value, goal: g, name: name(g, i), desc: desc(g), coins: 0 }));
}
const one = (id: string, cat: AchCategory, name: string, desc: string, _old: number, value: Achievement['value'], goal = 1) => list.push({ id, cat, name, desc, coins: 0, value, goal });
const unlockedBy = (k: string) => (s: MetaSave) => s.owned.filter((id) => BY_ID.get(id)?.unlock.k === k).length;

const ranks = ['見習い', '一人前', '熟練', '達人', '博士', '伝説'];

steps('quizOk', '暗記', ctr('quizOk'), [10, 100, 500, 2000, 5000, 10000], (g, i) => `正解 ${g}（${ranks[i]}）`, (g) => `問題に累計 ${g} 回正解する`, [30, 80, 200, 500, 1000, 2000]);
steps('streak', '暗記', ctr('bestStreak'), [5, 10, 20, 30, 50, 100], (g) => `連続正解 ${g}`, (g) => `${g} 問続けて正解する`, [30, 60, 150, 300, 600, 1500]);
steps('games', '対局', ctr('games'), [1, 10, 50, 100, 300], (g) => (g === 1 ? 'はじめての卓' : `対局 ${g} 回`), (g) => `対局を ${g} 回最後まで遊ぶ`, [50, 100, 300, 600, 1500]);
steps('firsts', '対局', ext('firsts'), [1, 10, 50, 100], (g) => (g === 1 ? 'はじめての 1 位' : `1 位 ${g} 回`), (g) => `対局で 1 位を ${g} 回とる`, [80, 200, 500, 1200]);
steps('wins', '対局', ctr('wins'), [1, 10, 50, 200, 500], (g) => (g === 1 ? 'はじめての和了' : `和了 ${g} 回`), (g) => `${g} 回和了る`, [50, 100, 300, 800, 2000]);
steps('online', '対局', ext('online'), [1, 20], (g) => (g === 1 ? '通信対戦デビュー' : `通信対戦 ${g} 回`), (g) => `通信対戦を ${g} 回遊ぶ`, [100, 400]);
steps('bestTotal', '役', ctr('bestTotal'), [8000, 16000, 32000, 48000], (g) => `${g.toLocaleString()} 点の手`, (g) => `1 回の和了で ${g} 点以上`, [100, 250, 500, 1000]);
steps('y.リーチ', '役', ext('y:リーチ'), [1, 10, 50], (g) => (g === 1 ? 'リーチで和了' : `リーチ和了 ${g} 回`), (g) => `リーチをかけて ${g} 回和了る`, [50, 150, 400]);
steps('y.一発', '役', ext('y:一発'), [1, 10], (g) => (g === 1 ? '一発' : `一発 ${g} 回`), (g) => `一発で ${g} 回和了る`, [100, 400]);
steps('y.ツモ', '役', ext('y:ツモ'), [1, 50], (g) => (g === 1 ? '自分で引いた' : `ツモ和了 ${g} 回`), (g) => `ツモで ${g} 回和了る`, [50, 300]);
steps('y.門前', '役', ext('y:門前'), [1, 50], (g) => (g === 1 ? '門前で和了' : `門前 ${g} 回`), (g) => `ポンせずに ${g} 回和了る`, [50, 300]);
steps('y.全問正解', '役', ext('y:全問正解'), [1, 20], (g) => (g === 1 ? '全問正解の和了' : `全問正解 ${g} 回`), (g) => `その局で 1 問も間違えずに ${g} 回和了る`, [100, 500]);
steps('y.速攻', '役', ext('y:速攻'), [1, 10], (g) => (g === 1 ? '速攻' : `速攻 ${g} 回`), (g) => `速攻で ${g} 回和了る`, [80, 300]);
steps('tier1', '役', ext('tier1'), [10, 100], (g) => `良い手 ${g} 回`, (g) => `良い役（段階 1 以上）で ${g} 回和了る`, [100, 600]);
steps('tier2', '役', ext('tier2'), [1, 10, 50], (g) => (g === 1 ? 'ロマン手' : `ロマン手 ${g} 回`), (g) => `ロマンの役（段階 2 以上）で ${g} 回和了る`, [150, 500, 1500]);
steps('yakuman', '役', ctr('yakuman'), [1, 5, 20], (g) => (g === 1 ? '役満級を出す' : `役満級 ${g} 回`), (g) => `役満級の手を ${g} 回和了る`, [500, 1500, 5000]);
steps('drills', '特訓', ctr('drills'), [1, 10, 50, 100, 300], (g) => (g === 1 ? 'はじめての特訓' : `特訓 ${g} 回`), (g) => `特訓を ${g} 回終える`, [50, 150, 400, 800, 2000]);
steps('drillPerfect', '特訓', ext('drillPerfect'), [1, 10], (g) => (g === 1 ? '満点の特訓' : `満点の特訓 ${g} 回`), (g) => `10 問以上の特訓を全問正解で ${g} 回終える`, [100, 500]);
steps('drillQ', '特訓', ext('drillQ'), [100, 1000, 5000], (g) => `特訓で ${g} 問`, (g) => `特訓で累計 ${g} 問に答える`, [80, 400, 1500]);
steps('login', 'ログイン', (s) => s.bestLogin, [3, 7, 30], (g) => `${g} 日連続`, (g) => `${g} 日続けて遊ぶ`, [60, 200, 1000]);
steps('days', 'ログイン', (s) => s.days, [10, 50, 100], (g) => `のべ ${g} 日`, (g) => `のべ ${g} 日遊ぶ`, [100, 400, 1000]);
steps('owned', '収集', ownedRate, [25, 50, 75, 100], (g) => (g === 100 ? '全スキン制覇' : `スキン ${g}%`), (g) => `全スキンの ${g}% を集める`, [300, 800, 1500, 5000]);
steps('traded', '収集', unlockedBy('stamp'), [1, 10, 30, 60], (g) => (g === 1 ? 'はじめての交換' : `交換 ${g} 個`), (g) => `スタンプでスキンを ${g} 個交換する`);
steps('cond', '収集', unlockedBy('cond'), [1, 5, 12, 22], (g) => (g === 1 ? '条件の SR' : `条件の SR ${g} 個`), (g) => `条件つきの SR を ${g} 個受け取る`);
steps('retest', '収集', unlockedBy('retest'), [1, 3, 9], (g) => (g === 1 ? '再テストの SSR' : `再テストの SSR ${g} 個`), (g) => `再テストの SSR を ${g} 個受け取る`);
one('dressup', '収集', '全身コーデ', '6 つの枠すべてを既定以外のスキンにする', 300, (s) => SLOTS.filter((k) => s.equipped[k] !== DEFAULTS[k]).length, 6);
steps('level', '育成', (s) => s.level, [5, 10, 20, 30, 50], (g) => `レベル ${g}`, (g) => `レベル ${g} になる`, [100, 250, 600, 1200, 3000]);
steps('stamps', '定着', ext('stampsEarned'), [10, 100, 500, 2000], (g) => `スタンプ ${g.toLocaleString()} 個`, (g) => `定着スタンプを累計 ${g.toLocaleString()} 個集める`);
steps('stageUps', '定着', ext('stageUps'), [10, 100, 1000, 5000], (g) => `段階上げ ${g.toLocaleString()} 回`, (g) => `期限の来た牌か新しい牌に正解して、段階を ${g.toLocaleString()} 回上げる`);
steps('stage5', '定着', ext('stage5'), [1, 50, 300], (g) => (g === 1 ? 'はじめての段階 5' : `段階 5 を ${g} 枚`), (g) => `牌を段階 5 まで上げる（${g} 回）`);
steps('reviews', '定着', ext('reviews'), [20, 200, 1000, 5000], (g) => `復習 ${g.toLocaleString()} 回`, (g) => `期限の来た牌を ${g.toLocaleString()} 回復習する`);
steps('chests', '定着', ext('chestIdx'), [1, 10, 50], (g) => (g === 1 ? 'はじめての箱' : `箱 ${g} 個`), (g) => `復習の箱を ${g} 個開ける`);
one('dojo', '定着', '道場とつながる', '単語道場の成果を取りこむ', 0, ext('dojoSeen'));

export const ACHIEVEMENTS: Achievement[] = list;
export const ACH_BY_ID = new Map(list.map((a) => [a.id, a]));

export function progress(a: Achievement, s: MetaSave): number {
  return Math.min(1, a.value(s) / a.goal);
}
