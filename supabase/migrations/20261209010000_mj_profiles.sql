-- Majicpie の表示名とアイコン。ログイン中の人なら誰のものでも読める（対戦相手に見せるため）。書けるのは本人だけ。
create table public.mj_profiles (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 16),
  avatar text check (avatar is null or (avatar like 'data:image/jpeg;base64,%' and char_length(avatar) <= 150000)),
  updated_at timestamptz not null default now()
);

alter table public.mj_profiles enable row level security;

create policy mj_profiles_select on public.mj_profiles for select to authenticated using (true);
create policy mj_profiles_insert on public.mj_profiles for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy mj_profiles_update on public.mj_profiles for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on public.mj_profiles from anon, authenticated;
grant select, insert on public.mj_profiles to authenticated;
grant update (name, avatar, updated_at) on public.mj_profiles to authenticated;
