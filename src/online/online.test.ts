import { describe, expect, it } from 'vitest';
import { makeThrottle, validBody } from './chat';
import { allWantAgain, seatsFor, type RoomConfig } from './rooms';
import { weekDays, weekStart } from './weekly';

describe('weekStart（月曜始まり・日本時間）', () => {
  it('日本時間の月曜 0 時で切り替わる', () => {
    // 2026-12-06 (日) 14:59:59Z = 日本時間 12-06 23:59:59（日曜）
    expect(weekStart(Date.parse('2026-12-06T14:59:59Z'))).toBe('2026-11-30');
    // 2026-12-06 15:00Z = 日本時間 12-07 0:00（月曜）
    expect(weekStart(Date.parse('2026-12-06T15:00:00Z'))).toBe('2026-12-07');
    expect(weekStart(Date.parse('2026-12-09T03:00:00Z'))).toBe('2026-12-07');
    expect(weekStart(Date.parse('2026-12-13T14:00:00Z'))).toBe('2026-12-07');
  });
  it('週の 7 日', () => {
    expect(weekDays('2026-12-28')).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']);
  });
});

describe('一言とスタンプ', () => {
  it('決まった id だけ通す', () => {
    expect(validBody({ kind: 'phrase', id: 0 })).toEqual({ kind: 'phrase', id: 0 });
    expect(validBody({ kind: 'phrase', id: 8 })).toBeNull();
    expect(validBody({ kind: 'phrase', id: 1.5 })).toBeNull();
    expect(validBody({ kind: 'stamp', id: 'gj' })).toEqual({ kind: 'stamp', id: 'gj' });
    expect(validBody({ kind: 'stamp', id: '<b>' })).toBeNull();
    expect(validBody({ kind: 'text', id: 'hi' })).toBeNull();
    expect(validBody(null)).toBeNull();
  });
  it('連打は 1.5 秒に 1 回まで（送り手ごと）', () => {
    const t = makeThrottle(1500);
    expect(t('a', 1000)).toBe(true);
    expect(t('a', 2000)).toBe(false);
    expect(t('b', 2000)).toBe(true);
    expect(t('a', 2500)).toBe(true);
  });
});

describe('再戦の票', () => {
  const seats = [
    { uid: 'a', name: 'A' },
    { uid: 'b', name: 'B' },
    { uid: null, name: 'CPU' },
    { uid: null, name: 'CPU' },
  ];
  it('席の人間全員が同じ終局で押したときだけ', () => {
    expect(allWantAgain(seats, [{ uid: 'a', again: 7 }], 7)).toBe(false);
    expect(allWantAgain(seats, [{ uid: 'a', again: 7 }, { uid: 'b', again: 6 }], 7)).toBe(false);
    expect(allWantAgain(seats, [{ uid: 'a', again: 7 }, { uid: 'b', again: 7 }, { uid: 'w', again: null }], 7)).toBe(true);
    expect(allWantAgain([{ uid: null, name: 'CPU' }], [], 1)).toBe(false);
  });
});

describe('席決め', () => {
  const base: RoomConfig = { deck: 'english', melds: 3, rounds: 1, skill: 0.8 };
  const ms = ['a', 'b', 'c', 'd', 'e'].map((u) => ({ user_id: u, name: u.toUpperCase() }));
  it('入室順に 4 人、足りない席は CPU', () => {
    expect(seatsFor(base, ms).map((s) => s.uid)).toEqual(['a', 'b', 'c', 'd']);
    expect(seatsFor(base, ms.slice(0, 2)).map((s) => s.uid)).toEqual(['a', 'b', null, null]);
  });
  it('ホストの並べ替えと観戦', () => {
    expect(seatsFor({ ...base, order: ['c', 'a'], bench: ['b'] }, ms).map((s) => s.uid)).toEqual(['c', 'a', 'd', 'e']);
  });
  it('席を混ぜても顔ぶれは同じ', () => {
    let k = 0;
    const seats = seatsFor({ ...base, seating: 'random' }, ms.slice(0, 3), () => [0.1, 0.9, 0.5][k++ % 3]);
    expect(seats.map((s) => s.uid ?? 'cpu').sort()).toEqual(['a', 'b', 'c', 'cpu']);
  });
});
