// 週間リーグ（mj_weekly）と、単語道場の今週の復習の正解数（daily_stats を読むだけ）。
// 週は月曜始まり（日本時間）。数は端末からの自己申告の増分を、サーバーの関数で足していく。
import { getClient } from './client';

export interface WeeklyDelta {
  stage_ups?: number;
  reviews?: number;
  stamps?: number;
  games?: number;
  wins?: number;
}

export interface WeeklyRow {
  user_id: string;
  name: string;
  stage_ups: number;
  reviews: number;
  stamps: number;
  games: number;
  wins: number;
}

export const WEEKLY_BOARDS = [
  { key: 'stage_ups', label: '段階上げ', unit: '回' },
  { key: 'reviews', label: '復習', unit: '回' },
  { key: 'wins', label: '勝ち', unit: '勝' },
] as const;
export type WeeklyBoard = 'stage_ups' | 'reviews' | 'wins' | 'stamps' | 'games';

const FIELDS = ['stage_ups', 'reviews', 'stamps', 'games', 'wins'] as const;
const DAY = 86400000;
const JST = 9 * 3600000;

function ymd(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** その時刻を含む週の月曜日（日本時間）を 'YYYY-MM-DD' で返す */
export function weekStart(now: Date | number = Date.now()): string {
  const t = (typeof now === 'number' ? now : now.getTime()) + JST;
  const dow = (new Date(t).getUTCDay() + 6) % 7; // 月曜 = 0
  return ymd(Math.floor(t / DAY) * DAY - dow * DAY);
}

/** 週の 7 日（月〜日）を 'YYYY-MM-DD' で返す */
export function weekDays(week: string): string[] {
  const t = Date.parse(`${week}T00:00:00Z`);
  return Array.from({ length: 7 }, (_, i) => ymd(t + i * DAY));
}

function clean(d: WeeklyDelta): Required<WeeklyDelta> {
  const out = {} as Required<WeeklyDelta>;
  for (const f of FIELDS) out[f] = Math.max(0, Math.floor(Number(d[f]) || 0));
  return out;
}

/** 自分の今週の行に増分を足す。uid は呼び出し側の確認用（サーバーはログイン中の本人の行にだけ書く）。 */
export async function pushWeekly(uid: string, name: string, delta: WeeklyDelta, week = weekStart()): Promise<void> {
  if (!uid) throw new Error('ログインしていない');
  const d = clean(delta);
  const { error } = await getClient().rpc('mj_weekly_add', {
    p_week: week,
    p_name: name.trim().slice(0, 16) || '名無し',
    p_stage_ups: Math.min(d.stage_ups, 5000),
    p_reviews: Math.min(d.reviews, 5000),
    p_stamps: Math.min(d.stamps, 5000),
    p_games: Math.min(d.games, 200),
    p_wins: Math.min(d.wins, 200),
  });
  if (error) throw new Error(`週間の記録の送信: ${error.message}`);
}

export async function fetchWeekly(week: string = weekStart(), board: WeeklyBoard = 'stage_ups', limit = 50): Promise<WeeklyRow[]> {
  const { data, error } = await getClient()
    .from('mj_weekly')
    .select('user_id,name,stage_ups,reviews,stamps,games,wins')
    .eq('week', week)
    .order(board, { ascending: false })
    .order('updated_at', { ascending: true })
    .limit(limit);
  if (error) throw new Error(`週間の順位の取得: ${error.message}`);
  return (data ?? []) as WeeklyRow[];
}

// ---------------------------------------------------------------- 送る前にためておく
// 復習 1 回ごとに通信しないよう、増分は端末にためておき、まとめて送る（flushWeekly）。

const PENDING_KEY = 'majicpie.weekly.pending.v1';
type Pending = Record<string, Required<WeeklyDelta>>;

function loadPending(): Pending {
  try {
    const v = JSON.parse(localStorage.getItem(PENDING_KEY) ?? '{}') as unknown;
    return v && typeof v === 'object' ? (v as Pending) : {};
  } catch {
    return {};
  }
}

function savePending(p: Pending): void {
  try {
    localStorage.setItem(PENDING_KEY, JSON.stringify(p));
  } catch {
    // 保存できなくても遊べる
  }
}

/** 増分を端末にためる（通信しない）。統合担当が reward の各所から呼ぶ。 */
export function addWeekly(delta: WeeklyDelta, now: Date | number = Date.now()): void {
  const p = loadPending();
  const w = weekStart(now);
  const d = clean(delta);
  const cur = p[w] ?? clean({});
  for (const f of FIELDS) cur[f] += d[f];
  p[w] = cur;
  savePending(p);
}

/** ためていない今週の分（自分の表示用） */
export function pendingWeekly(week = weekStart()): Required<WeeklyDelta> {
  return loadPending()[week] ?? clean({});
}

/** ためた増分を送る。今週と先週の分だけ送り、もっと古い分は捨てる。送れた週だけ消す。 */
export async function flushWeekly(uid: string, name: string): Promise<void> {
  const p = loadPending();
  const now = weekStart();
  const prev = weekStart(Date.parse(`${now}T00:00:00Z`) - JST - DAY);
  for (const week of Object.keys(p)) {
    if (week !== now && week !== prev) {
      delete p[week];
      continue;
    }
    const d = p[week];
    if (FIELDS.every((f) => !d[f])) {
      delete p[week];
      continue;
    }
    // 1 回の上限を超える分は次に回す
    const send: Required<WeeklyDelta> = { stage_ups: Math.min(d.stage_ups, 5000), reviews: Math.min(d.reviews, 5000), stamps: Math.min(d.stamps, 5000), games: Math.min(d.games, 200), wins: Math.min(d.wins, 200) };
    await pushWeekly(uid, name, send, week);
    const left = loadPending();
    const cur = left[week];
    if (cur) {
      for (const f of FIELDS) cur[f] = Math.max(0, cur[f] - send[f]);
      if (FIELDS.every((f) => !cur[f])) delete left[week];
    }
    savePending(left);
    return flushWeekly(uid, name);
  }
  savePending(p);
}

// ---------------------------------------------------------------- 単語道場（読むだけ）

export interface DojoRow {
  user_id: string;
  name: string;
  review_correct: number;
}

/** 単語道場の daily_stats から、その週の review_correct の合計を名前つきで並べる（読むだけ） */
export async function fetchDojoWeekly(week: string = weekStart(), limit = 50): Promise<DojoRow[]> {
  const days = weekDays(week);
  const sb = getClient();
  const { data, error } = await sb.from('daily_stats').select('user_id,review_correct').gte('day', days[0]).lte('day', days[6]).limit(5000);
  if (error) throw new Error(`単語道場の記録の取得: ${error.message}`);
  const sum = new Map<string, number>();
  for (const r of (data ?? []) as { user_id: string; review_correct: number | null }[]) sum.set(r.user_id, (sum.get(r.user_id) ?? 0) + (r.review_correct ?? 0));
  const top = [...sum].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, limit);
  if (top.length === 0) return [];
  const { data: names, error: e2 } = await sb.from('profiles').select('user_id,name').in('user_id', top.map(([u]) => u));
  if (e2) throw new Error(`単語道場の名前の取得: ${e2.message}`);
  const nameOf = new Map(((names ?? []) as { user_id: string; name: string }[]).map((r) => [r.user_id, r.name]));
  return top.map(([user_id, review_correct]) => ({ user_id, name: nameOf.get(user_id) ?? '名無し', review_correct }));
}
