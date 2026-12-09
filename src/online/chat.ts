// 部屋ごとの Realtime チャンネル。DB には書かない。
// - broadcast: 定型の一言と表情のスタンプ（送れるのは決まった id だけ。自由な文は送らない）
// - presence: だれがいるか（観戦者を含む）と、再戦（もう一局）の票
import type { RealtimeChannel } from '@supabase/supabase-js';
import { getClient } from './client';

export const PHRASES = ['よろしく', 'ナイス', 'どんまい', 'はやく', 'それロン?', 'つよい', 'もう一局', 'おつかれ'] as const;

/** 表情のスタンプ。文字と図形（CSS の形）で作る。絵文字は使わない。 */
export const STAMPS = [
  { id: 'smile', text: '^ ^', shape: 'round', color: 'yellow' },
  { id: 'cry', text: 'T T', shape: 'round', color: 'teal' },
  { id: 'wow', text: '!?', shape: 'burst', color: 'orange' },
  { id: 'gj', text: 'GJ', shape: 'star', color: 'yellow' },
  { id: 'think', text: '...', shape: 'cloud', color: 'paper' },
  { id: 'angry', text: '> <', shape: 'round', color: 'coral' },
  { id: 'cool', text: '-_-b', shape: 'square', color: 'purple' },
  { id: 'heart', text: 'Thx', shape: 'heart', color: 'coral' },
] as const;
export type StampId = (typeof STAMPS)[number]['id'];

export type ChatBody = { kind: 'phrase'; id: number } | { kind: 'stamp'; id: StampId };
export interface ChatMessage {
  uid: string;
  body: ChatBody;
  at: number;
}

/** 1 人が送れる間隔 */
export const CHAT_GAP_MS = 1500;
/** 吹き出しを出しておく時間 */
export const CHAT_SHOW_MS = 2500;

export interface Presence {
  uid: string;
  name: string;
  watch: boolean;
  /** 再戦の票: 終局したときの部屋の version。今の version と同じなら「もう一局」を押している */
  again: number | null;
  /** ロビーで「準備 OK」を押している */
  ready?: boolean;
}

/** 受け取った本文が決まったものか確かめる（知らないものは捨てる） */
export function validBody(b: unknown): ChatBody | null {
  const o = b as { kind?: unknown; id?: unknown } | null;
  if (!o || typeof o !== 'object') return null;
  if (o.kind === 'phrase' && typeof o.id === 'number' && Number.isInteger(o.id) && o.id >= 0 && o.id < PHRASES.length) return { kind: 'phrase', id: o.id };
  if (o.kind === 'stamp' && STAMPS.some((s) => s.id === o.id)) return { kind: 'stamp', id: o.id as StampId };
  return null;
}

/** 送り手ごとの間隔を守る。通してよければ true（受け取り側でも同じ決まりで捨てる）。 */
export function makeThrottle(gap = CHAT_GAP_MS) {
  const last = new Map<string, number>();
  return (uid: string, now = Date.now()): boolean => {
    const t = last.get(uid);
    if (t !== undefined && now - t < gap) return false;
    last.set(uid, now);
    return true;
  };
}

export interface Live {
  /** 一言かスタンプを送る。間隔が短すぎたら false */
  send: (body: ChatBody) => boolean;
  /** 自分の presence を書き換える */
  track: (patch: Partial<Omit<Presence, 'uid'>>) => void;
  close: () => void;
}

export function openLive(
  code: string,
  me: { uid: string; name: string; watch: boolean },
  on: { message: (m: ChatMessage) => void; presence: (all: Presence[]) => void },
): Live {
  const sb = getClient();
  const throttleIn = makeThrottle(CHAT_GAP_MS - 200); // 遅延のゆらぎの分だけゆるめる
  const throttleOut = makeThrottle();
  let mine: Presence = { uid: me.uid, name: me.name, watch: me.watch, again: null };
  let ready = false;
  let closed = false;
  const channel: RealtimeChannel = sb.channel(`mj-live-${code}`, { config: { broadcast: { self: false }, presence: { key: me.uid } } });
  const emitPresence = () => {
    const state = channel.presenceState<Presence>();
    const all: Presence[] = [];
    for (const [uid, list] of Object.entries(state)) {
      const p = list[list.length - 1];
      if (p) all.push({ uid, name: String(p.name ?? '').slice(0, 16), watch: !!p.watch, again: typeof p.again === 'number' ? p.again : null, ready: !!p.ready });
    }
    if (!closed) on.presence(all);
  };
  channel
    .on('broadcast', { event: 'chat' }, ({ payload }) => {
      const p = payload as { uid?: unknown; body?: unknown };
      const body = validBody(p.body);
      if (closed || !body || typeof p.uid !== 'string' || p.uid === me.uid || !throttleIn(p.uid)) return;
      on.message({ uid: p.uid, body, at: Date.now() });
    })
    .on('presence', { event: 'sync' }, emitPresence)
    .subscribe((status) => {
      if (status !== 'SUBSCRIBED') return;
      ready = true;
      void channel.track(mine);
    });
  return {
    send(body) {
      if (!throttleOut(me.uid)) return false;
      on.message({ uid: me.uid, body, at: Date.now() });
      void channel.send({ type: 'broadcast', event: 'chat', payload: { uid: me.uid, body } });
      return true;
    },
    track(patch) {
      mine = { ...mine, ...patch };
      if (ready) void channel.track(mine);
    },
    close() {
      closed = true;
      void sb.removeChannel(channel);
    },
  };
}
