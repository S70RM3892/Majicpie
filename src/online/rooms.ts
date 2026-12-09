import type { DeckKey } from '../data/decks';
import { getClient, type Account } from './client';
import type { Packed } from './serialize';

export interface RoomConfig {
  deck: DeckKey;
  melds: number;
  rounds: number;
  skill: number;
  /** CPU の性格。mix は 1 人ずつ違う性格 */
  cpuStyle?: 'mix' | 'gachi' | 'roman' | 'zako';
  /** 1 役しばり */
  shibari?: boolean;
  /** 協力戦（全員で目標の点を目指す） */
  mode?: 'versus' | 'coop';
  /** 自分の手番で考えられる秒数。無指定は 40 */
  thinkSec?: number;
  /** 開始の点。無指定は 25000 */
  startScore?: number;
  /** 協力戦: 1 局の誤答の許し。無指定は 5 */
  coopLives?: number;
  /** 席順。join = ロビーの並びのまま、random = 開始のたびに混ぜる */
  seating?: 'join' | 'random';
  /** ホストが並べた席の順（uid）。ここに無い人は入室順で後ろに付く */
  order?: string[];
  /** 席に着かず観戦に回る人（uid） */
  bench?: string[];
  /** 卓の人数（4〜8）。無指定は 4。5 人以上は大卓 */
  seats?: number;
}

export const CPU_NAMES = ['CPU 東', 'CPU 南', 'CPU 西', 'CPU 北', 'CPU 中', 'CPU 發', 'CPU 白', 'CPU 春'];
/** 卓の人数（設定が壊れていても 4〜8 に収める） */
export function tableSize(config: RoomConfig): number {
  return Math.min(8, Math.max(4, Math.round(config.seats ?? 4)));
}

/** ロビーに並べる順（ホストの並べ替え → 入室順） */
export function orderMembers(config: RoomConfig, members: Member[]): Member[] {
  const rank = (m: Member) => {
    const i = (config.order ?? []).indexOf(m.user_id);
    return i < 0 ? 1e6 + members.indexOf(m) : i;
  };
  return [...members].sort((a, b) => rank(a) - rank(b));
}

/** 対局の席を決める。観戦に回した人は除き、卓の人数に足りない席は CPU。rand は 0 以上 1 未満（席を混ぜるときだけ使う）。 */
export function seatsFor(config: RoomConfig, members: Member[], rand: () => number = Math.random): Seat[] {
  const bench = config.bench ?? [];
  const humans: Seat[] = orderMembers(config, members)
    .filter((m) => !bench.includes(m.user_id))
    .slice(0, tableSize(config))
    .map((m) => ({ uid: m.user_id, name: m.name }));
  const seats: Seat[] = [...humans, ...CPU_NAMES.slice(humans.length, tableSize(config)).map((name) => ({ uid: null, name }))];
  if (config.seating === 'random') {
    for (let i = seats.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [seats[i], seats[j]] = [seats[j], seats[i]];
    }
  }
  return seats;
}

const MIX = ['gachi', 'roman', 'zako'] as const;
/** k 番目の CPU の性格 */
export function cpuStyleOf(style: RoomConfig['cpuStyle'], k: number): 'gachi' | 'roman' | 'zako' {
  return !style || style === 'mix' ? MIX[k % 3] : style;
}

/** 席。uid が null の席は CPU。 */
export interface Seat {
  uid: string | null;
  name: string;
}

export interface Room {
  code: string;
  host: string;
  config: RoomConfig;
  seats: Seat[];
  status: 'lobby' | 'playing';
  state: Packed | null;
  version: number;
}

export interface Member {
  user_id: string;
  name: string;
}

const COLS = 'code,host,config,seats,status,state,version';
// 読み間違えやすい文字（0 O 1 I）は使わない
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function fail(what: string, error: { message: string } | null): void {
  if (error) throw new Error(`${what}: ${error.message}`);
}

function newCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(5));
  return [...bytes].map((b) => ALPHABET[b % ALPHABET.length]).join('');
}

async function addMember(code: string, me: Account): Promise<void> {
  const { error } = await getClient().from('mj_members').insert({ room: code, user_id: me.id, name: me.name });
  if (!error || error.code === '23505') return; // 23505: もう参加している
  if (error.code === '23503') throw new Error('その部屋は見つかりません');
  fail('入室', error);
}

export async function createRoom(me: Account, config: RoomConfig): Promise<Room> {
  const sb = getClient();
  // 自分が前に作った部屋は片付ける
  await sb.from('mj_rooms').delete().eq('host', me.id);
  const { data, error } = await sb.from('mj_rooms').insert({ code: newCode(), host: me.id, config }).select(COLS).single();
  fail('部屋の作成', error);
  await addMember((data as Room).code, me);
  return data as Room;
}

export async function joinRoom(me: Account, code: string): Promise<Room> {
  await addMember(code, me);
  const room = await fetchRoom(code);
  if (!room) throw new Error('その部屋は見つかりません');
  return room;
}

export async function leaveRoom(me: Account, room: Room): Promise<void> {
  const sb = getClient();
  if (room.host === me.id) await sb.from('mj_rooms').delete().eq('code', room.code);
  else await sb.from('mj_members').delete().eq('room', room.code).eq('user_id', me.id);
}

export async function fetchRoom(code: string): Promise<Room | null> {
  const { data, error } = await getClient().from('mj_rooms').select(COLS).eq('code', code).maybeSingle();
  fail('部屋の取得', error);
  return data as Room | null;
}

export async function fetchMembers(code: string): Promise<Member[]> {
  const { data, error } = await getClient().from('mj_members').select('user_id,name').eq('room', code).order('joined_at');
  fail('参加者の取得', error);
  return (data ?? []) as Member[];
}

/**
 * 部屋を書き換える。version が手元と同じときだけ成功する（他の人が先に書いていたら false）。
 */
export async function pushRoom(room: Room, patch: Partial<Pick<Room, 'seats' | 'status' | 'state' | 'config'>>): Promise<boolean> {
  const { data, error } = await getClient()
    .from('mj_rooms')
    .update({ ...patch, version: room.version + 1 })
    .eq('code', room.code)
    .eq('version', room.version)
    .select('version');
  fail('送信', error);
  return (data ?? []).length > 0;
}

/** 部屋の変更を受け取る。取りこぼしに備えて定期的にも読みにいく。戻り値で解除。 */
export function watchRoom(code: string, onRoom: (room: Room | null) => void): () => void {
  const sb = getClient();
  let stopped = false;
  const refresh = () =>
    fetchRoom(code)
      .then((r) => !stopped && onRoom(r))
      .catch(() => {});
  const channel = sb
    .channel(`mj-room-${code}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'mj_rooms', filter: `code=eq.${code}` }, (payload) => {
      if (stopped) return;
      if (payload.eventType === 'DELETE') onRoom(null);
      else onRoom(payload.new as Room);
    })
    .subscribe();
  const timer = setInterval(refresh, 3000);
  return () => {
    stopped = true;
    clearInterval(timer);
    void sb.removeChannel(channel);
  };
}

/** 観戦: 部屋の番号で部屋を読む（席は取らない・書けない）。無ければ null。 */
export async function spectateRoom(code: string): Promise<Room | null> {
  const { data, error } = await getClient().rpc('mj_spectate', { p_code: code });
  fail('観戦', error);
  const rows = (data ?? []) as Room[];
  return rows[0] ?? null;
}

/** 観戦者は部屋の表を直接は読めないので、定期的に読みにいく。戻り値で解除。 */
export function watchSpectate(code: string, onRoom: (room: Room | null) => void, everyMs = 1500): () => void {
  let stopped = false;
  let busy = false;
  const tick = () => {
    if (busy) return;
    busy = true;
    spectateRoom(code)
      .then((r) => !stopped && onRoom(r))
      .catch(() => {})
      .finally(() => (busy = false));
  };
  tick();
  const timer = setInterval(tick, everyMs);
  return () => {
    stopped = true;
    clearInterval(timer);
  };
}

/** 再戦: 席に着いている人間の全員が、この終局（version）で「もう一局」を押しているか */
export function allWantAgain(seats: Seat[], votes: { uid: string; again: number | null }[], version: number): boolean {
  const humans = seats.flatMap((s) => (s.uid ? [s.uid] : []));
  return humans.length > 0 && humans.every((u) => votes.some((v) => v.uid === u && v.again === version));
}
