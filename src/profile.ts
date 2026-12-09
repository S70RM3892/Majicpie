// 自分の名前とアイコン。端末（localStorage）に持ち、ログイン中はサーバーにも置いて対戦相手に見せる。
export interface Profile {
  name: string;
  /** 正方形に切り抜いた JPEG の data URL */
  avatar: string | null;
}

const KEY = 'majicpie.profile.v1';
export const AVATAR_SIZE = 256;

export function loadProfile(): Profile | null {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Profile | null;
    return p && typeof p.name === 'string' ? { name: p.name, avatar: p.avatar ?? null } : null;
  } catch {
    return null;
  }
}

export function saveProfile(p: Profile): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    // 保存できなくても遊べる
  }
}

/** 画像ファイルを中央で正方形に切り抜き、AVATAR_SIZE に縮めた JPEG にする（元の解像度は問わない） */
export async function fileToAvatar(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = AVATAR_SIZE;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, AVATAR_SIZE, AVATAR_SIZE);
    ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE);
    return canvas.toDataURL('image/jpeg', 0.82);
  } catch {
    throw new Error('画像を読み込めませんでした');
  } finally {
    URL.revokeObjectURL(url);
  }
}
