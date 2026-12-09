// 自分の名前と画像。端末（localStorage）に持ち、ログイン中はサーバーにも置いて対戦相手に見せる。
export interface Profile {
  name: string;
  /** 席に出す丸アイコン（正方形の JPEG の data URL）。art から切り出す。 */
  avatar: string | null;
  /** 和了のカットインに出す一枚絵（横長の JPEG の data URL） */
  art?: string | null;
  /** アイコンにする位置（art の中の割合 0〜1） */
  focus?: [number, number];
}

const KEY = 'majicpie.profile.v1';
const AVATAR_SIZE = 256;
const ART_WIDTH = 1280;
/** 一枚絵の縦横比（横 ÷ 縦）の範囲。外れる分は中央で切り落とす。 */
const ART_RATIO: [number, number] = [1.2, 2.6];

export function loadProfile(): Profile | null {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Profile | null;
    return p && typeof p.name === 'string' ? { name: p.name, avatar: p.avatar ?? null, art: p.art ?? null, focus: p.focus } : null;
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

async function loadImage(src: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = src;
  try {
    await img.decode();
  } catch {
    throw new Error('画像を読み込めませんでした');
  }
  return img;
}

/** 画像ファイルを一枚絵にする（元の解像度は問わない。横 1280px まで縮め、極端な縦横比は中央で切る）。 */
export async function fileToArt(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    let [sw, sh] = [img.naturalWidth, img.naturalHeight];
    const ratio = Math.min(ART_RATIO[1], Math.max(ART_RATIO[0], sw / sh));
    if (sw / sh > ratio) sw = sh * ratio;
    else sh = sw / ratio;
    const w = Math.min(ART_WIDTH, Math.round(sw));
    const h = Math.round(w / ratio);
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [w, h];
    canvas.getContext('2d')!.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', 0.82);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** 一枚絵の focus の位置を中心に、丸アイコン用の正方形を切り出す */
export async function artToAvatar(art: string, focus: [number, number]): Promise<string> {
  const img = await loadImage(art);
  const side = Math.min(img.naturalWidth, img.naturalHeight) * 0.62;
  const x = Math.min(img.naturalWidth - side, Math.max(0, focus[0] * img.naturalWidth - side / 2));
  const y = Math.min(img.naturalHeight - side, Math.max(0, focus[1] * img.naturalHeight - side / 2));
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = AVATAR_SIZE;
  canvas.getContext('2d')!.drawImage(img, x, y, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE);
  return canvas.toDataURL('image/jpeg', 0.85);
}
