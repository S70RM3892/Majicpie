import { getMeta } from '../meta';
import { getClient } from './client';

export interface RankRow {
  user_id: string;
  name: string;
  level: number;
  quiz_ok: number;
  best_streak: number;
  games: number;
  wins: number;
  best_total: number;
  best_yaku: string;
  yakuman: number;
  drills: number;
}

/** 順位表の種類: 並べる列と、見出し */
export const BOARDS = [
  { key: 'quiz_ok', label: '正解数', unit: '問' },
  { key: 'best_streak', label: '連続正解', unit: '連続' },
  { key: 'best_total', label: '最高の和了', unit: '点' },
  { key: 'wins', label: '勝った対局', unit: '勝' },
  { key: 'level', label: 'レベル', unit: '' },
  { key: 'drills', label: '特訓', unit: '回' },
] as const;
export type BoardKey = (typeof BOARDS)[number]['key'];

/** 自分の累計の記録をサーバーに置く。記録は端末にあるものをそのまま送る（自己申告）。 */
export async function pushRank(uid: string, name: string): Promise<void> {
  const m = getMeta();
  const c = m.counters;
  const { error } = await getClient()
    .from('mj_rank')
    .upsert({
      user_id: uid,
      name: name.trim().slice(0, 16) || '名無し',
      level: Math.max(1, Math.min(9999, m.level)),
      quiz_ok: c.quizOk,
      best_streak: c.bestStreak,
      games: c.games,
      wins: c.wins,
      best_total: c.bestTotal,
      best_yaku: c.bestYaku.slice(0, 40),
      yakuman: c.yakuman,
      drills: c.drills,
      updated_at: new Date().toISOString(),
    });
  if (error) throw new Error(`記録の送信: ${error.message}`);
}

export async function fetchRank(board: BoardKey, limit = 50): Promise<RankRow[]> {
  const { data, error } = await getClient().from('mj_rank').select('user_id,name,level,quiz_ok,best_streak,games,wins,best_total,best_yaku,yakuman,drills').order(board, { ascending: false }).order('updated_at', { ascending: true }).limit(limit);
  if (error) throw new Error(`順位表の取得: ${error.message}`);
  return (data ?? []) as RankRow[];
}
