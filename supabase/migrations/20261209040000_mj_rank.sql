-- Majicpie のランキング。端末が自分の累計の記録を置くだけの表（自己申告。友達どうしで遊ぶ前提）。
-- ログイン中の人なら誰の行でも読める。書けるのは本人の行だけ。
create table public.mj_rank (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 16),
  level integer not null default 1 check (level between 1 and 9999),
  quiz_ok integer not null default 0 check (quiz_ok between 0 and 100000000),
  best_streak integer not null default 0 check (best_streak between 0 and 1000000),
  games integer not null default 0 check (games between 0 and 10000000),
  wins integer not null default 0 check (wins between 0 and 10000000),
  best_total integer not null default 0 check (best_total between 0 and 100000000),
  best_yaku text not null default '' check (char_length(best_yaku) <= 40),
  yakuman integer not null default 0 check (yakuman between 0 and 10000000),
  drills integer not null default 0 check (drills between 0 and 10000000),
  updated_at timestamptz not null default now()
);

alter table public.mj_rank enable row level security;

create policy mj_rank_select on public.mj_rank for select to authenticated using (true);
create policy mj_rank_insert on public.mj_rank for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy mj_rank_update on public.mj_rank for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on public.mj_rank from anon, authenticated;
-- upsert は主キー列の update 権限も要る。行の持ち主は RLS の with check が守る。
grant select, insert, update on public.mj_rank to authenticated;

create index mj_rank_quiz_ok on public.mj_rank (quiz_ok desc);
create index mj_rank_best_total on public.mj_rank (best_total desc);
