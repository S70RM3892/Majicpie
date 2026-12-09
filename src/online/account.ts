// 名前 + 合言葉のサインイン。Kioxia（tango-dojo）と同じ方式なので、同じアカウントで入れる。
// 下では Supabase Auth のメール + パスワードを使うが、メールは名前から作る合成アドレスで、利用者には見せない。
import { NAME_EMAIL_DOMAIN } from './config';

export const NAME_MAX = 16;
export const PASSPHRASE_MIN = 6;
const PASSPHRASE_MAX_BYTES = 72;

function nameKey(name: string): string {
  return name.trim().normalize('NFKC').toLowerCase();
}

export async function nameToEmail(name: string): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(nameKey(name))));
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `n-${hex.slice(0, 32)}@${NAME_EMAIL_DOMAIN}`;
}

export function nameProblem(name: string): string | null {
  const n = [...name.trim()].length;
  if (n === 0) return '名前を入れてください';
  if (n > NAME_MAX) return `名前は ${NAME_MAX} 文字までです`;
  return null;
}

export function passphraseProblem(pass: string): string | null {
  if ([...pass].length < PASSPHRASE_MIN) return `合言葉は ${PASSPHRASE_MIN} 文字以上にしてください`;
  if (new TextEncoder().encode(pass).length > PASSPHRASE_MAX_BYTES) return '合言葉が長すぎます';
  return null;
}

/** Supabase Auth のエラーを利用者向けの日本語にする */
export function authErrorMessage(e: unknown): string {
  const err = e as { message?: string; code?: string; name?: string; status?: number } | null;
  const msg = err?.message ?? String(e);
  const code = err?.code ?? '';
  if (code === 'user_already_exists' || /already registered|already exists/i.test(msg)) return 'その名前は使われています。合言葉が合っていれば「ログイン」で入れます';
  if (code === 'invalid_credentials' || /invalid login credentials/i.test(msg)) return '名前か合言葉が違います';
  if (err?.name === 'AuthRetryableFetchError' || /failed to fetch|networkerror|load failed/i.test(msg) || err?.status === 0) return '通信できませんでした';
  return `うまくいきませんでした（${msg}）`;
}
