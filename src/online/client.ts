import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import type { Profile } from '../profile';
import { authErrorMessage, isTaken, MSG_TAKEN, nameToEmail } from './account';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from './config';

let client: SupabaseClient | null = null;

export function getClient(): SupabaseClient {
  client ??= createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: 'majicpie-auth' },
  });
  return client;
}

export interface Account {
  id: string;
  name: string;
}

function toAccount(user: User): Account {
  const n = (user.user_metadata as { name?: unknown } | undefined)?.name;
  return { id: user.id, name: typeof n === 'string' && n.trim() ? n.trim().slice(0, 16) : '名無し' };
}

export async function currentAccount(): Promise<Account | null> {
  const { data } = await getClient().auth.getSession();
  return data.session ? toAccount(data.session.user) : null;
}

export async function signUp(name: string, passphrase: string): Promise<Account> {
  const res = await getClient()
    .auth.signUp({ email: await nameToEmail(name), password: passphrase, options: { data: { name: name.trim() } } })
    .catch((e: unknown) => ({ data: { user: null, session: null }, error: e }));
  // 登録済みの名前（単語道場で作ったものを含む）なら、同じ合言葉でそのままログインする
  if (res.error && isTaken(res.error)) {
    return signIn(name, passphrase).catch(() => {
      throw new Error(MSG_TAKEN);
    });
  }
  if (res.error) throw new Error(authErrorMessage(res.error));
  if (!res.data.session || !res.data.user) throw new Error('登録できませんでした（サーバー側でメール確認が有効になっている）');
  return toAccount(res.data.user);
}

export async function signIn(name: string, passphrase: string): Promise<Account> {
  const res = await getClient()
    .auth.signInWithPassword({ email: await nameToEmail(name), password: passphrase })
    .catch((e: unknown) => ({ data: { user: null }, error: e }));
  if (res.error || !res.data.user) throw new Error(authErrorMessage(res.error));
  return toAccount(res.data.user);
}

export async function signOut(): Promise<void> {
  await getClient().auth.signOut();
}

/** 自分の表示名とアイコンをサーバーに置く（対戦相手に見せる） */
export async function pushProfile(uid: string, p: Profile): Promise<void> {
  const { error } = await getClient()
    .from('mj_profiles')
    .upsert({ user_id: uid, name: p.name.trim().slice(0, 16) || '名無し', avatar: p.avatar, art: p.art ?? null, updated_at: new Date().toISOString() });
  if (error) throw new Error(`プロフィールの保存: ${error.message}`);
}

export async function fetchProfiles(uids: string[]): Promise<Record<string, Profile>> {
  if (uids.length === 0) return {};
  const { data, error } = await getClient().from('mj_profiles').select('user_id,name,avatar').in('user_id', uids);
  if (error) throw new Error(`プロフィールの取得: ${error.message}`);
  return Object.fromEntries(((data ?? []) as { user_id: string; name: string; avatar: string | null }[]).map((r) => [r.user_id, { name: r.name, avatar: r.avatar }]));
}

/** カットイン用の一枚絵（大きいので、対局が始まるときだけ読む） */
export async function fetchArts(uids: string[]): Promise<Record<string, string | null>> {
  if (uids.length === 0) return {};
  const { data, error } = await getClient().from('mj_profiles').select('user_id,art').in('user_id', uids);
  if (error) throw new Error(`画像の取得: ${error.message}`);
  return Object.fromEntries(((data ?? []) as { user_id: string; art: string | null }[]).map((r) => [r.user_id, r.art]));
}
