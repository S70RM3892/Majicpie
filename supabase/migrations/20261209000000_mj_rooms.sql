-- Majicpie のオンライン対戦: 部屋と参加者。
-- 対局の状態は部屋の行に丸ごと持ち、参加者が version を見て書き換える（先に書いた方が勝つ）。

create schema if not exists mj_private;

create table public.mj_rooms (
  code text primary key check (code ~ '^[A-Z0-9]{5}$'),
  host uuid not null default auth.uid() references auth.users (id) on delete cascade,
  config jsonb not null,
  seats jsonb not null default '[]'::jsonb,
  status text not null default 'lobby' check (status in ('lobby', 'playing')),
  state jsonb,
  version integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.mj_members (
  room text not null references public.mj_rooms (code) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 16),
  joined_at timestamptz not null default now(),
  primary key (room, user_id)
);

create index mj_rooms_host_idx on public.mj_rooms (host);
create index mj_members_user_idx on public.mj_members (user_id);

alter table public.mj_rooms enable row level security;
alter table public.mj_members enable row level security;

-- 参加者かどうか。mj_members のポリシーから mj_members を読むと再帰するので、関数にして RLS の外で調べる。
-- 公開スキーマには置かない（API から直接は呼べない）。
create function mj_private.is_member(r text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.mj_members m where m.room = r and m.user_id = (select auth.uid()));
$$;

revoke all on function mj_private.is_member(text) from public;
grant usage on schema mj_private to authenticated;
grant execute on function mj_private.is_member(text) to authenticated;

create policy mj_rooms_select on public.mj_rooms for select to authenticated
  using (host = (select auth.uid()) or mj_private.is_member(code));
create policy mj_rooms_insert on public.mj_rooms for insert to authenticated
  with check (host = (select auth.uid()));
create policy mj_rooms_update on public.mj_rooms for update to authenticated
  using (mj_private.is_member(code)) with check (mj_private.is_member(code));
create policy mj_rooms_delete on public.mj_rooms for delete to authenticated
  using (host = (select auth.uid()));

create policy mj_members_select on public.mj_members for select to authenticated
  using (mj_private.is_member(room));
create policy mj_members_insert on public.mj_members for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy mj_members_delete on public.mj_members for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.mj_rooms, public.mj_members from anon, authenticated;
grant select, insert, delete on public.mj_rooms to authenticated;
grant update (config, seats, status, state, version) on public.mj_rooms to authenticated;
grant select, insert, delete on public.mj_members to authenticated;

alter publication supabase_realtime add table public.mj_rooms;
