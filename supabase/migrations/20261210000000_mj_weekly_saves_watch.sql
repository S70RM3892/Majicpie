-- Majicpie 第 3 版: 週間リーグ、端末間の保存、観戦。
-- 新しい mj_ の表と関数だけを作る。既存の表（単語道場のものも、mj_rooms などの既存の mj_ の表も）は変えない。

-- ---------------------------------------------------------------- 週間リーグ
-- 週は月曜始まり（日本時間）。行は 1 人 1 週に 1 つ。数は端末からの自己申告の増分を足していく。
create table public.mj_weekly (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  week date not null check (extract(isodow from week) = 1),
  name text not null check (char_length(name) between 1 and 16),
  stage_ups integer not null default 0 check (stage_ups between 0 and 1000000),
  reviews integer not null default 0 check (reviews between 0 and 1000000),
  stamps integer not null default 0 check (stamps between 0 and 1000000),
  games integer not null default 0 check (games between 0 and 100000),
  wins integer not null default 0 check (wins between 0 and 100000),
  updated_at timestamptz not null default now(),
  primary key (user_id, week)
);

alter table public.mj_weekly enable row level security;

create policy mj_weekly_select on public.mj_weekly for select to authenticated using (true);
create policy mj_weekly_insert on public.mj_weekly for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy mj_weekly_update on public.mj_weekly for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on public.mj_weekly from anon, authenticated;
grant select, insert, update on public.mj_weekly to authenticated;

create index mj_weekly_week_stage on public.mj_weekly (week, stage_ups desc);
create index mj_weekly_week_reviews on public.mj_weekly (week, reviews desc);
create index mj_weekly_week_wins on public.mj_weekly (week, wins desc);

-- 自分の行に増分を足す（同時に送っても取りこぼさない）。呼んだ人の権限で動くので RLS がそのまま効く。
-- 週は今週か先週だけ受け付ける（週をまたいでから送られた先週の分のため）。
create function public.mj_weekly_add(
  p_week date, p_name text, p_stage_ups integer, p_reviews integer, p_stamps integer, p_games integer, p_wins integer
) returns void
language plpgsql security invoker set search_path = ''
as $$
declare
  this_week date := (date_trunc('week', now() at time zone 'Asia/Tokyo'))::date;
begin
  if (select auth.uid()) is null then raise exception 'not signed in'; end if;
  if p_week is null or p_week not in (this_week, this_week - 7) then raise exception 'bad week'; end if;
  if least(p_stage_ups, p_reviews, p_stamps, p_games, p_wins) < 0
     or greatest(p_stage_ups, p_reviews, p_stamps) > 5000 or greatest(p_games, p_wins) > 200 then
    raise exception 'bad delta';
  end if;
  insert into public.mj_weekly as w (user_id, week, name, stage_ups, reviews, stamps, games, wins)
  values ((select auth.uid()), p_week, p_name, p_stage_ups, p_reviews, p_stamps, p_games, p_wins)
  on conflict (user_id, week) do update set
    name = excluded.name,
    stage_ups = least(w.stage_ups + excluded.stage_ups, 1000000),
    reviews = least(w.reviews + excluded.reviews, 1000000),
    stamps = least(w.stamps + excluded.stamps, 1000000),
    games = least(w.games + excluded.games, 100000),
    wins = least(w.wins + excluded.wins, 100000),
    updated_at = now();
end;
$$;

revoke all on function public.mj_weekly_add(date, text, integer, integer, integer, integer, integer) from public, anon;
grant execute on function public.mj_weekly_add(date, text, integer, integer, integer, integer, integer) to authenticated;

-- ---------------------------------------------------------------- 端末間の保存
-- 自分の行だけ読める・書ける。合成は端末側（importMeta / importStudy）で行う。
create table public.mj_saves (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  meta jsonb check (meta is null or octet_length(meta::text) <= 1048576),
  study jsonb check (study is null or octet_length(study::text) <= 1048576),
  updated_at timestamptz not null default now()
);

alter table public.mj_saves enable row level security;

create policy mj_saves_select on public.mj_saves for select to authenticated
  using (user_id = (select auth.uid()));
create policy mj_saves_insert on public.mj_saves for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy mj_saves_update on public.mj_saves for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on public.mj_saves from anon, authenticated;
-- upsert は主キー列の update 権限も要る。行の持ち主は RLS の with check が守る。
grant select, insert, update on public.mj_saves to authenticated;

-- ---------------------------------------------------------------- 観戦
-- 部屋の番号を知っているログイン済みの人に、その部屋を 1 行だけ見せる（席は取らない・書けない）。
-- mj_rooms の RLS は参加者だけに読ませるので、ここだけ定義者の権限で読む。番号で 1 行を引くだけで、一覧はできない。
create function public.mj_spectate(p_code text)
returns table (code text, host uuid, config jsonb, seats jsonb, status text, state jsonb, version integer)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null then raise exception 'not signed in'; end if;
  return query
    select r.code, r.host, r.config, r.seats, r.status, r.state, r.version
    from public.mj_rooms r where r.code = p_code;
end;
$$;

revoke all on function public.mj_spectate(text) from public, anon;
grant execute on function public.mj_spectate(text) to authenticated;
