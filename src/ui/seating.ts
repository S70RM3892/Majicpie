// 卓のどの辺に誰を置くか。自分は下、手番の順（反時計回り）に右 → 上 → 左。
// 5 人以上の大卓は、1 つの辺に 2〜3 人が並ぶ。
export type Side = 'bottom' | 'right' | 'top' | 'left';

/** 右・上・左に置く人数（自分を除く） */
const SPLIT: Record<number, [number, number, number]> = {
  2: [0, 1, 0],
  3: [1, 0, 1],
  4: [1, 1, 1],
  5: [1, 2, 1],
  6: [1, 3, 1],
  7: [2, 2, 2],
  8: [2, 3, 2],
};

/** k 番目（自分から数えて k 人あと）の人が座る辺。k = 0 は自分。 */
export function sidesFor(n: number): Side[] {
  const [r, t, l] = SPLIT[n] ?? SPLIT[4];
  return ['bottom', ...Array<Side>(r).fill('right'), ...Array<Side>(t).fill('top'), ...Array<Side>(l).fill('left')];
}

/** 席の色（席の番号順）。5 人目からは大卓用 */
export const SEAT_COLORS = ['#f08a2e', '#2ea69a', '#7d63b8', '#f2c230', '#e2594a', '#4aa3df', '#3a9f66', '#b85c9e'];
/** 席の呼び名 */
export const WINDS = ['東', '南', '西', '北', '中', '發', '白', '春'];
