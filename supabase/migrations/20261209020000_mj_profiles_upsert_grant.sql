-- upsert（insert ... on conflict do update）は主キー列の update 権限も要る。行の持ち主は RLS の with check が守る。
grant update on public.mj_profiles to authenticated;
