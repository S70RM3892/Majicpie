/** 牌の刻印。組の番号から決まる（画面の絵と同じ規則）。 */
export interface Emblem {
  /** 形: 0=丸 1=竹 2=菱 */
  shape: 0 | 1 | 2;
  /** 色: 0=朱 1=緑 2=紺 */
  ink: 0 | 1 | 2;
  /** 個数 */
  count: 1 | 2 | 3;
}

export const SHAPE_NAMES = ['丸', '竹', '菱'] as const;
export const INK_NAMES = ['朱', '緑', '紺'] as const;

export function emblemOf(fam: number): Emblem {
  return {
    shape: (fam % 3) as Emblem['shape'],
    ink: (Math.floor(fam / 3) % 3) as Emblem['ink'],
    count: ((Math.floor(fam / 9) % 3) + 1) as Emblem['count'],
  };
}
