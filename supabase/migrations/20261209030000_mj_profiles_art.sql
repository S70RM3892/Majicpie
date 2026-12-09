-- 和了のカットインに出す一枚絵（横長の JPEG）。大きいので、アイコンとは別に必要なときだけ読む。
alter table public.mj_profiles
  add column art text check (art is null or (art like 'data:image/jpeg;base64,%' and char_length(art) <= 700000));
