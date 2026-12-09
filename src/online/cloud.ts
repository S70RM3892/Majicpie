// 端末間の保存（mj_saves）。サーバーには自分の行が 1 つだけある。
// 合成そのものは meta の importMeta と study の importStudy が行う。ここでは関数を引数で受け取る。
import { getClient } from './client';

export interface CloudSave {
  /** exportMeta() の結果（JSON の文字列） */
  meta: string | null;
  /** exportStudy() の結果（JSON の文字列） */
  study: string | null;
  updated_at: string;
}

/** 各 1 MB まで（サーバーの check と同じ） */
export const SAVE_MAX_BYTES = 1048576;

function parse(what: string, json: string | null | undefined): unknown {
  if (json == null || json === '') return null;
  if (new TextEncoder().encode(json).length > SAVE_MAX_BYTES) throw new Error(`${what}が大きすぎる（1 MB まで）`);
  try {
    return JSON.parse(json);
  } catch {
    throw new Error(`${what}が JSON になっていない`);
  }
}

export async function pullSave(uid: string): Promise<CloudSave | null> {
  const { data, error } = await getClient().from('mj_saves').select('meta,study,updated_at').eq('user_id', uid).maybeSingle();
  if (error) throw new Error(`保存の取得: ${error.message}`);
  if (!data) return null;
  const r = data as { meta: unknown; study: unknown; updated_at: string };
  return { meta: r.meta == null ? null : JSON.stringify(r.meta), study: r.study == null ? null : JSON.stringify(r.study), updated_at: r.updated_at };
}

export async function pushSave(uid: string, save: { meta?: string | null; study?: string | null }): Promise<void> {
  const row: Record<string, unknown> = { user_id: uid, updated_at: new Date().toISOString() };
  if (save.meta !== undefined) row.meta = parse('ごほうびの記録', save.meta);
  if (save.study !== undefined) row.study = parse('暗記の記録', save.study);
  const { error } = await getClient().from('mj_saves').upsert(row);
  if (error) throw new Error(`保存の送信: ${error.message}`);
}

/** 同期に使う関数（統合担当が ../meta と ../study から渡す） */
export interface SaveFns {
  exportMeta: () => string;
  importMeta: (json: string) => void;
  exportStudy: () => string;
  importStudy: (json: string) => void;
}

/**
 * 同期: サーバーの保存を手元に合成してから、合成した結果を送り返す。
 * 合成の決まりは import 側（大きい方・和集合など）にあるので、何度やっても同じになる。
 */
export async function syncSave(uid: string, fns: SaveFns): Promise<{ pulled: boolean; updated_at: string }> {
  const remote = await pullSave(uid);
  if (remote?.meta) fns.importMeta(remote.meta);
  if (remote?.study) fns.importStudy(remote.study);
  await pushSave(uid, { meta: fns.exportMeta(), study: fns.exportStudy() });
  return { pulled: !!remote, updated_at: new Date().toISOString() };
}
