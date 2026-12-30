create table tasbih_events (
  owner text not null default (current_setting('request.headers', true)::json->>'x-sync-key'),
  id text not null, zikr text not null, day date not null, n int not null,
  ts bigint not null, manual boolean not null,
  inserted_at timestamptz not null default now(),
  primary key (owner, id));
create table tasbih_zikr (
  owner text not null default (current_setting('request.headers', true)::json->>'x-sync-key'),
  id text not null, name text not null, target int not null,
  deleted boolean not null, updated bigint not null,
  primary key (owner, id));
alter table tasbih_events enable row level security;
alter table tasbih_zikr enable row level security;
create policy own on tasbih_events for all to anon
  using (owner = current_setting('request.headers', true)::json->>'x-sync-key')
  with check (owner = current_setting('request.headers', true)::json->>'x-sync-key');
create policy own on tasbih_zikr for all to anon
  using (owner = current_setting('request.headers', true)::json->>'x-sync-key')
  with check (owner = current_setting('request.headers', true)::json->>'x-sync-key');
grant select, insert, update on tasbih_events, tasbih_zikr to anon;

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
