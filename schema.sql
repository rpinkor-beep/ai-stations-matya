create table public.workshop_answers (
  key text primary key,
  kind text not null check (kind in ('station', 'personal')),
  data jsonb not null,
  first_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp()
);
create table public.workshop_config (key text primary key, value jsonb not null);
-- No policies on purpose: browsers never touch the tables, only the function below.
alter table public.workshop_answers enable row level security;
alter table public.workshop_config enable row level security;
revoke all on public.workshop_answers, public.workshop_config from anon, authenticated;
insert into public.workshop_config values
  ('host_code', '"CHANGE_ME"'),
  ('links', '{"1":"https://share.gemini.google/FgqSqml7CTXN","2":"","3":"","4":"https://share.gemini.google/RikvvGT2lQfx"}');

create or replace function public.stations_api(body jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  route text := body->>'route'; action text := body->>'action';
  id text := coalesce(body->>'id', ''); grp text := coalesce(body->>'group', '');
  nm text := left(btrim(coalesce(body->>'name', '')), 40);
  k text; d jsonb; filled text; g text; url text;
begin
  if route = 'config' then
    return jsonb_build_object('links', (select c.value from public.workshop_config c where c.key = 'links'),
      'groups', (select coalesce(jsonb_object_agg(w.data->>'group', w.data->'a'), '{}') from public.workshop_answers w where w.kind = 'station'));
  end if;

  if route = 'answer' then
    if body->>'kind' = 'station' and grp ~ '^[1-4]$' then
      -- One shared answer per group: items 0-2 are the questions, item 3 is the members' names. A null item means "not changed", so two phones in a group do not erase each other.
      if jsonb_typeof(body->'answers') is distinct from 'array' then return '{"error":"bad_request"}'; end if;
      d := jsonb_build_array(left(btrim(body#>>'{answers,0}'), 2000), left(btrim(body#>>'{answers,1}'), 2000), left(btrim(body#>>'{answers,2}'), 2000), left(btrim(body#>>'{answers,3}'), 300));
      insert into public.workshop_answers as w (key, kind, data)
        values ('station/' || grp, 'station', jsonb_build_object('group', grp, 'a', jsonb_build_array(coalesce(d->>0, ''), coalesce(d->>1, ''), coalesce(d->>2, ''), coalesce(d->>3, ''))))
        on conflict (key) do update set updated_at = clock_timestamp(), data = jsonb_build_object('group', grp, 'a',
          jsonb_build_array(coalesce(d->>0, w.data#>>'{a,0}'), coalesce(d->>1, w.data#>>'{a,1}'), coalesce(d->>2, w.data#>>'{a,2}'), coalesce(d->>3, w.data#>>'{a,3}', '')));
      return '{"ok":true}';
    elsif body->>'kind' = 'personal' and id ~ '^[a-z0-9-]{16,40}$' then
      if nm = '' then return '{"error":"name"}'; end if;
      select coalesce(jsonb_agg(left(t.v, 40)), '[]') into d from (
        select e.v from jsonb_array_elements_text(case when jsonb_typeof(body->'tools') = 'array' then body->'tools' else '[]'::jsonb end) as e(v) where btrim(e.v) <> '' limit 12) t;
      d := jsonb_build_object('name', nm, 'tools', d, 'other', left(btrim(coalesce(body->>'other', '')), 200), 'level', left(btrim(coalesce(body->>'level', '')), 60),
        'hope', left(btrim(coalesce(body->>'hope', '')), 2000), 'learn', left(btrim(coalesce(body->>'learn', '')), 2000));
      filled := concat(d->'tools'->>0, d->>'other', d->>'level', d->>'hope', d->>'learn');
      k := 'personal/' || id;
    else return '{"error":"bad_request"}'; end if;
    if filled = '' then return '{"error":"empty"}'; end if;
    insert into public.workshop_answers as w (key, kind, data) values (k, body->>'kind', d)
      on conflict (key) do update set data = excluded.data, updated_at = clock_timestamp();
    return '{"ok":true}';
  end if;

  if route = 'host' then
    if (body->>'code') is distinct from (select c.value #>> '{}' from public.workshop_config c where c.key = 'host_code') then
      perform pg_catalog.pg_sleep(0.5);
      return '{"error":"code"}';
    end if;
    if action = 'stations' then
      return jsonb_build_object(
        'rows', (select coalesce(jsonb_agg(w.data || jsonb_build_object('key', w.key) order by w.first_at), '[]') from public.workshop_answers w where w.kind = 'station'),
        'personalCount', (select count(*) from public.workshop_answers w where w.kind = 'personal'));
    elsif action = 'personal' then
      return jsonb_build_object('rows', (select coalesce(jsonb_agg(w.data || jsonb_build_object('key', w.key) order by w.first_at), '[]') from public.workshop_answers w where w.kind = 'personal'));
    elsif action = 'links' then
      d := '{}';
      foreach g in array array['1','2','3','4'] loop
        url := left(btrim(coalesce(body->'links'->>g, '')), 1000);
        if url <> '' and url !~ '^https://[^[:space:]]+$' then return jsonb_build_object('error', 'link', 'group', g); end if;
        d := d || jsonb_build_object(g, url);
      end loop;
      update public.workshop_config c set value = d where c.key = 'links';
      return '{"ok":true}';
    elsif action = 'reset' and body->>'what' in ('station/', 'personal/') then
      delete from public.workshop_answers w where w.kind = rtrim(body->>'what', '/');
      return '{"ok":true}';
    end if;
  end if;
  return '{"error":"not_found"}';
end $$;
revoke all on function public.stations_api(jsonb) from public;
grant execute on function public.stations_api(jsonb) to anon, authenticated;
