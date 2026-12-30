-- Run once if you already ran the first schema.sql
alter table tasbih_events add column if not exists deleted boolean not null default false,
  add column if not exists updated bigint not null default 0;
alter table tasbih_zikr add column if not exists category text not null default 'Anytime',
  add column if not exists arabic text, add column if not exists meaning text;
create or replace function tasbih_newest() returns trigger language plpgsql as $$
begin if new.updated < old.updated then return null; end if; return new; end $$;
create or replace function tasbih_touch() returns trigger language plpgsql as $$
begin new.inserted_at = now(); return new; end $$;
create or replace trigger a_newest before update on tasbih_events for each row execute function tasbih_newest();
create or replace trigger b_touch before update on tasbih_events for each row execute function tasbih_touch();
create or replace trigger a_newest before update on tasbih_zikr for each row execute function tasbih_newest();
notify pgrst, 'reload schema';
