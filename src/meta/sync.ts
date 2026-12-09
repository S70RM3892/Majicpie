// 端末間の同期。保存を文字列にして渡し、受け取った側で合成する。
// 合成の決まり: counters は大きい方、owned と achievements は和集合、stampsEarned / stampsSpent は大きい方、
// xp / level は大きい方、equipped は新しい側（ext.equipAt）。
import type { SkinSlot } from './index';
import { BY_ID, SLOTS } from './skins';
import { applySkins, commit, current, draft, migrate, syncStamps, type MetaSave } from './store';

export function exportMeta(): string {
  return JSON.stringify({ v: 3, meta: current() });
}

const num = (v: unknown, d = 0) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Number(v) : d);

/** 受け取った保存を今の保存に合成する。読めないものは無視する（落ちない） */
export function importMeta(json: string): void {
  let o: Partial<MetaSave>;
  try {
    const raw = JSON.parse(json) as { meta?: Partial<MetaSave> } & Partial<MetaSave>;
    o = (raw && typeof raw === 'object' && raw.meta && typeof raw.meta === 'object' ? raw.meta : raw) ?? {};
    if (!o || typeof o !== 'object') return;
  } catch {
    return;
  }
  const d = draft();
  // 相手の ext を数だけにして、移行前の保存なら同じ決まりで移してから比べる
  const ext: Record<string, number> = {};
  for (const [k, v] of Object.entries(o.ext ?? {})) if (Number.isFinite(v)) ext[k] = v as number;
  const other = { coins: num(o.coins), ext } as MetaSave;
  migrate(other, num(o.stamps));

  // ext はどれも累計か最大値なので、大きい方を採る（equipAt も「新しい方」と同じ）
  const theirEquipAt = other.ext.equipAt ?? 0;
  const mineEquipAt = d.ext.equipAt ?? 0;
  for (const [k, v] of Object.entries(other.ext)) d.ext[k] = Math.max(d.ext[k] ?? 0, v);
  syncStamps(d);
  d.coins = 0;

  // counters
  const c = (o.counters ?? {}) as Partial<MetaSave['counters']>;
  for (const k of Object.keys(d.counters) as (keyof MetaSave['counters'])[]) {
    if (k === 'bestYaku') continue;
    (d.counters[k] as number) = Math.max(d.counters[k] as number, num(c[k]));
  }
  if (num(c.bestTotal) > (current().counters.bestTotal ?? 0) && typeof c.bestYaku === 'string') d.counters.bestYaku = c.bestYaku;

  // 和集合（今の一覧に無いスキンは捨てる）
  if (Array.isArray(o.owned)) d.owned = [...new Set([...d.owned, ...o.owned.filter((id) => typeof id === 'string' && BY_ID.has(id))])];
  if (Array.isArray(o.achievements)) d.achievements = [...new Set([...d.achievements, ...o.achievements.filter((id) => typeof id === 'string')])];

  // レベルと経験値は組で比べる（レベルが上なら経験値もその側）
  const lv = num(o.level, 1);
  const xp = num(o.xp);
  if (lv > d.level || (lv === d.level && xp > d.xp)) {
    d.level = lv;
    d.xp = xp;
  }

  // ログインの記録
  if (typeof o.lastDaily === 'string' && o.lastDaily > d.lastDaily) {
    d.lastDaily = o.lastDaily;
    d.loginStreak = num(o.loginStreak, d.loginStreak);
  }
  d.days = Math.max(d.days, num(o.days));
  d.bestLogin = Math.max(d.bestLogin, num(o.bestLogin));

  // 装備は新しい側。持っていないものは付けない
  if (theirEquipAt > mineEquipAt && o.equipped && typeof o.equipped === 'object') {
    for (const slot of SLOTS) {
      const id = (o.equipped as Record<SkinSlot, string>)[slot];
      if (id && d.owned.includes(id) && BY_ID.get(id)?.slot === slot) d.equipped[slot] = id;
    }
  }
  commit(d);
  applySkins();
}
