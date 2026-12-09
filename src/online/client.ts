import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import { authErrorMessage, nameToEmail } from './account';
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
