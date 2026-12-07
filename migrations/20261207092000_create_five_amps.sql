-- Five Amps: homes, their members, power sources, appliances and an event log.
-- Every table has row level security. A signed-in user sees only the homes they are a member of.

create schema private;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.homes (
  id                uuid primary key default gen_random_uuid(),
  name              text not null check (char_length(name) between 1 and 60),
  join_code         text not null unique,
  active_source_id  uuid,
  source_changed_at timestamptz not null default now(),
  source_changed_by text,
  created_by        text not null default auth.uid(),
  created_at        timestamptz not null default now()
);
create index homes_created_by_idx on public.homes (created_by);

create table public.home_members (
  home_id   uuid not null references public.homes (id) on delete cascade,
  user_id   text not null default auth.uid(),
  name      text not null check (char_length(name) between 1 and 40),
  joined_at timestamptz not null default now(),
  primary key (home_id, user_id)
);
create index home_members_user_idx on public.home_members (user_id);

-- A power source is what feeds the home right now, with its limit:
-- a generator subscription, the state grid, solar with a battery.
create table public.sources (
  id         uuid primary key default gen_random_uuid(),
  home_id    uuid not null references public.homes (id) on delete cascade,
  label      text not null check (char_length(label) between 1 and 40),
  kind       text not null default 'other' check (kind in ('generator', 'grid', 'solar', 'other')),
  limit_amps numeric(6, 2) not null check (limit_amps > 0 and limit_amps <= 400),
  volts      smallint not null default 220 check (volts between 90 and 260),
  position   smallint not null default 0
);
create index sources_home_idx on public.sources (home_id);

alter table public.homes
  add constraint homes_active_source_fk
  foreign key (active_source_id) references public.sources (id) on delete set null;

create table public.appliances (
  id              uuid primary key default gen_random_uuid(),
  home_id         uuid not null references public.homes (id) on delete cascade,
  name            text not null check (char_length(name) between 1 and 40),
  icon            text not null default 'plug' check (char_length(icon) between 1 and 24),
  watts           integer not null check (watts between 1 and 30000),
  always_on       boolean not null default false,
  default_minutes smallint check (default_minutes between 1 and 1440),
  is_on           boolean not null default false,
  on_by           text,
  on_by_name      text,
  on_at           timestamptz,
  on_until        timestamptz,
  position        smallint not null default 0,
  created_at      timestamptz not null default now()
);
create index appliances_home_idx on public.appliances (home_id);

-- What happened in a home: an appliance went on or off, the board refused one,
-- someone turned one on anyway, the power source changed.
create table public.home_events (
  id           bigint generated always as identity primary key,
  home_id      uuid not null references public.homes (id) on delete cascade,
  kind         text not null check (kind in ('on', 'off', 'refused', 'forced', 'source')),
  appliance_id uuid,
  label        text check (char_length(label) <= 40),
  by_user      text not null default auth.uid(),
  by_name      text check (char_length(by_name) <= 40),
  load_w       integer check (load_w between 0 and 1000000),
  limit_w      integer check (limit_w between 0 and 1000000),
  at           timestamptz not null default now()
);
create index home_events_home_at_idx on public.home_events (home_id, at desc);

-- One row per label scan, to cap what the AI feature can cost.
create table public.scan_log (
  id      bigint generated always as identity primary key,
  user_id text not null,
  at      timestamptz not null default now()
);
create index scan_log_user_at_idx on public.scan_log (user_id, at desc);
create index scan_log_at_idx on public.scan_log (at desc);

-- ---------------------------------------------------------------------------
-- Membership helper. A policy on home_members that reads home_members would
-- recurse, so the caller's home ids come from a definer function in a schema
-- the Data API does not serve.
-- ---------------------------------------------------------------------------

create function private.my_home_ids() returns setof uuid
  language sql stable security definer set search_path = ''
  as $$ select home_id from public.home_members where user_id = (select auth.uid()) $$;

revoke all on function private.my_home_ids() from public;
grant usage on schema private to authenticated;
grant execute on function private.my_home_ids() to authenticated;

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------

alter table public.homes        enable row level security;
alter table public.home_members enable row level security;
alter table public.sources      enable row level security;
alter table public.appliances   enable row level security;
alter table public.home_events  enable row level security;
alter table public.scan_log     enable row level security;

-- homes: members read and rename; only the creator deletes. Homes are created
-- through create_home() and joined through join_home(), so there is no insert grant,
-- and the active source changes only through switch_source().
create policy "homes_select_member" on public.homes for select to authenticated
  using (id in (select private.my_home_ids()) or created_by = (select auth.uid()));
create policy "homes_update_member" on public.homes for update to authenticated
  using (id in (select private.my_home_ids()))
  with check (id in (select private.my_home_ids()));
create policy "homes_delete_creator" on public.homes for delete to authenticated
  using (created_by = (select auth.uid()));
grant select, delete on public.homes to authenticated;
grant update (name) on public.homes to authenticated;

-- home_members: members see each other; a member renames or removes only themself.
create policy "members_select_same_home" on public.home_members for select to authenticated
  using (home_id in (select private.my_home_ids()));
create policy "members_update_self" on public.home_members for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "members_delete_self" on public.home_members for delete to authenticated
  using (user_id = (select auth.uid()));
grant select, delete on public.home_members to authenticated;
grant update (name) on public.home_members to authenticated;

-- sources and appliances: every member of the home reads and edits them. An appliance's
-- on/off columns are not granted: they change only through turn_on() and turn_off().
create policy "sources_select_member" on public.sources for select to authenticated
  using (home_id in (select private.my_home_ids()));
create policy "sources_insert_member" on public.sources for insert to authenticated
  with check (home_id in (select private.my_home_ids()));
create policy "sources_update_member" on public.sources for update to authenticated
  using (home_id in (select private.my_home_ids()))
  with check (home_id in (select private.my_home_ids()));
create policy "sources_delete_member" on public.sources for delete to authenticated
  using (home_id in (select private.my_home_ids()));
grant select, insert, update, delete on public.sources to authenticated;

create policy "appliances_select_member" on public.appliances for select to authenticated
  using (home_id in (select private.my_home_ids()));
create policy "appliances_insert_member" on public.appliances for insert to authenticated
  with check (home_id in (select private.my_home_ids()));
create policy "appliances_update_member" on public.appliances for update to authenticated
  using (home_id in (select private.my_home_ids()))
  with check (home_id in (select private.my_home_ids()));
create policy "appliances_delete_member" on public.appliances for delete to authenticated
  using (home_id in (select private.my_home_ids()));
grant select, delete on public.appliances to authenticated;
grant insert (id, home_id, name, icon, watts, always_on, default_minutes, position) on public.appliances to authenticated;
grant update (name, icon, watts, always_on, default_minutes, position) on public.appliances to authenticated;

-- home_events: members read. Only the functions below write events.
create policy "events_select_member" on public.home_events for select to authenticated
  using (home_id in (select private.my_home_ids()));
grant select on public.home_events to authenticated;

-- scan_log: no policy and no grant. Only consume_scan() below touches it.

-- ---------------------------------------------------------------------------
-- Size limits. The free plan gives each backend 1 GB of storage, and a backend
-- that reaches its storage limit is paused, so nothing here grows without bound.
-- ---------------------------------------------------------------------------

create function private.limit_sources() returns trigger
  language plpgsql security definer set search_path = ''
  as $$
begin
  if (select count(*) from public.sources where home_id = new.home_id) >= 6 then
    raise exception 'A home can have at most 6 power sources.' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger sources_limit before insert on public.sources
  for each row execute function private.limit_sources();

create function private.limit_appliances() returns trigger
  language plpgsql security definer set search_path = ''
  as $$
begin
  if (select count(*) from public.appliances where home_id = new.home_id) >= 60 then
    raise exception 'A home can have at most 60 appliances.' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger appliances_limit before insert on public.appliances
  for each row execute function private.limit_appliances();

-- At most 600 events per home per hour, and the log keeps 60 days.
create function private.limit_events() returns trigger
  language plpgsql security definer set search_path = ''
  as $$
begin
  if (select count(*) from public.home_events
      where home_id = new.home_id and at > now() - interval '1 hour') >= 600 then
    raise exception 'Too many events for this home in the last hour.' using errcode = 'P0001';
  end if;
  delete from public.home_events where home_id = new.home_id and at < now() - interval '60 days';
  return new;
end $$;
create trigger home_events_limit before insert on public.home_events
  for each row execute function private.limit_events();

-- ---------------------------------------------------------------------------
-- Functions the app calls through the Data API (/rest/rpc)
-- ---------------------------------------------------------------------------

-- Creates a home with its sources and appliances and makes the caller its first member.
-- p_sources:    [{"label","kind","limit_amps","volts"}], the first one becomes the active source
-- p_appliances: [{"name","icon","watts","always_on","default_minutes"}]
create function public.create_home(p_name text, p_member_name text, p_sources jsonb, p_appliances jsonb)
  returns uuid
  language plpgsql security definer set search_path = ''
  as $$
declare
  v_uid    text := (select auth.uid());
  v_home   uuid;
  v_first  uuid;
  v_source uuid;
  v_item   jsonb;
  v_pos    smallint := 0;
begin
  if v_uid is null then
    raise exception 'Sign in first.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.home_members where user_id = v_uid) >= 5 then
    raise exception 'You can be in at most 5 homes.' using errcode = 'P0001';
  end if;
  if p_sources is null or jsonb_typeof(p_sources) <> 'array' or jsonb_array_length(p_sources) < 1 then
    raise exception 'A home needs at least one power source.' using errcode = 'P0001';
  end if;

  insert into public.homes (name, join_code, created_by)
  values (
    btrim(p_name),
    upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
    v_uid
  )
  returning id into v_home;

  insert into public.home_members (home_id, user_id, name)
  values (v_home, v_uid, btrim(p_member_name));

  for v_item in select * from jsonb_array_elements(p_sources) loop
    insert into public.sources (home_id, label, kind, limit_amps, volts, position)
    values (
      v_home,
      btrim(v_item ->> 'label'),
      coalesce(v_item ->> 'kind', 'other'),
      (v_item ->> 'limit_amps')::numeric,
      coalesce((v_item ->> 'volts')::smallint, 220),
      v_pos
    )
    returning id into v_source;
    if v_first is null then
      v_first := v_source;
    end if;
    v_pos := v_pos + 1;
  end loop;

  update public.homes
  set active_source_id = v_first, source_changed_by = btrim(p_member_name)
  where id = v_home;

  v_pos := 0;
  if p_appliances is not null and jsonb_typeof(p_appliances) = 'array' then
    for v_item in select * from jsonb_array_elements(p_appliances) loop
      insert into public.appliances (home_id, name, icon, watts, always_on, default_minutes, position)
      values (
        v_home,
        btrim(v_item ->> 'name'),
        coalesce(v_item ->> 'icon', 'plug'),
        (v_item ->> 'watts')::integer,
        coalesce((v_item ->> 'always_on')::boolean, false),
        (v_item ->> 'default_minutes')::smallint,
        v_pos
      );
      v_pos := v_pos + 1;
    end loop;
  end if;

  return v_home;
end $$;

-- Joins the home that has this code. Returns the home id.
create function public.join_home(p_code text, p_member_name text)
  returns uuid
  language plpgsql security definer set search_path = ''
  as $$
declare
  v_uid  text := (select auth.uid());
  v_home uuid;
begin
  if v_uid is null then
    raise exception 'Sign in first.' using errcode = 'P0001';
  end if;
  select id into v_home from public.homes
  where join_code = upper(regexp_replace(coalesce(p_code, ''), '[^0-9A-Za-z]', '', 'g'));
  if v_home is null then
    raise exception 'No home has this code.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.home_members where home_id = v_home and user_id = v_uid) then
    return v_home;
  end if;
  if (select count(*) from public.home_members where user_id = v_uid) >= 5 then
    raise exception 'You can be in at most 5 homes.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.home_members where home_id = v_home) >= 12 then
    raise exception 'This home already has 12 members.' using errcode = 'P0001';
  end if;
  insert into public.home_members (home_id, user_id, name)
  values (v_home, v_uid, btrim(p_member_name));
  return v_home;
end $$;

-- Everything the board shows, in one call. Runs as the caller, so row level
-- security decides what comes back: a non-member gets {"home": null}.
create function public.get_board(p_home uuid)
  returns jsonb
  language sql stable set search_path = ''
  as $$
  select jsonb_build_object(
    'now', now(),
    'home', (select to_jsonb(h) from public.homes h where h.id = p_home),
    'sources', coalesce((select jsonb_agg(to_jsonb(s) order by s.position, s.label)
                         from public.sources s where s.home_id = p_home), '[]'::jsonb),
    'appliances', coalesce((select jsonb_agg(to_jsonb(a) order by a.position, a.created_at)
                            from public.appliances a where a.home_id = p_home), '[]'::jsonb),
    'members', coalesce((select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'name', m.name) order by m.joined_at)
                         from public.home_members m where m.home_id = p_home), '[]'::jsonb)
  )
$$;

-- The load of a home right now, in watts: everything that is always on plus
-- everything switched on whose timer has not run out. p_except leaves one appliance out.
create function private.home_load_w(p_home uuid, p_except uuid) returns integer
  language sql stable security definer set search_path = ''
  as $$
  select coalesce(sum(a.watts), 0)::integer
  from public.appliances a
  where a.home_id = p_home
    and (p_except is null or a.id <> p_except)
    and (a.always_on or (a.is_on and (a.on_until is null or a.on_until > now())))
$$;
revoke all on function private.home_load_w(uuid, uuid) from public;

-- Turns an appliance on if the home has room for it. This function is the only way
-- to switch one on. The home row is locked first, so two people who tap at the same
-- moment are answered one after the other and cannot both take the last amps.
-- p_force turns it on even when it does not fit (the board then shows the home as
-- over its limit). The function runs as its owner, so it checks membership itself.
create function public.turn_on(p_appliance uuid, p_minutes integer, p_force boolean default false)
  returns jsonb
  language plpgsql security definer set search_path = ''
  as $$
declare
  v_uid     text := (select auth.uid());
  v_app     public.appliances%rowtype;
  v_name    text;
  v_limit_w integer;
  v_load_w  integer;
  v_fits    boolean;
begin
  select * into v_app from public.appliances where id = p_appliance;
  if found then
    select m.name into v_name from public.home_members m
    where m.home_id = v_app.home_id and m.user_id = v_uid;
  end if;
  if v_uid is null or v_app.id is null or v_name is null then
    raise exception 'Appliance not found.' using errcode = 'P0001';
  end if;

  perform 1 from public.homes where id = v_app.home_id for update;

  select round(s.limit_amps * s.volts)::integer into v_limit_w
  from public.homes h join public.sources s on s.id = h.active_source_id
  where h.id = v_app.home_id;

  v_load_w := private.home_load_w(v_app.home_id, v_app.id);
  v_fits := v_limit_w is null or v_load_w + v_app.watts <= v_limit_w;

  if not v_fits and not coalesce(p_force, false) then
    insert into public.home_events (home_id, kind, appliance_id, label, by_user, by_name, load_w, limit_w)
    values (v_app.home_id, 'refused', v_app.id, v_app.name, v_uid, v_name, v_load_w + v_app.watts, v_limit_w);
    return jsonb_build_object('ok', false, 'load_w', v_load_w, 'watts', v_app.watts, 'limit_w', v_limit_w);
  end if;

  update public.appliances
  set is_on = true,
      on_by = v_uid,
      on_by_name = v_name,
      on_at = now(),
      on_until = case when p_minutes is null or p_minutes <= 0 then null
                      else now() + make_interval(mins => least(p_minutes, 1440)) end
  where id = v_app.id;

  insert into public.home_events (home_id, kind, appliance_id, label, by_user, by_name, load_w, limit_w)
  values (v_app.home_id, case when v_fits then 'on' else 'forced' end, v_app.id, v_app.name, v_uid, v_name,
          v_load_w + v_app.watts, v_limit_w);

  return jsonb_build_object('ok', true, 'forced', not v_fits, 'load_w', v_load_w + v_app.watts,
                            'watts', v_app.watts, 'limit_w', v_limit_w);
end $$;

create function public.turn_off(p_appliance uuid)
  returns jsonb
  language plpgsql security definer set search_path = ''
  as $$
declare
  v_uid     text := (select auth.uid());
  v_app     public.appliances%rowtype;
  v_name    text;
  v_limit_w integer;
  v_load_w  integer;
begin
  select * into v_app from public.appliances where id = p_appliance;
  if found then
    select m.name into v_name from public.home_members m
    where m.home_id = v_app.home_id and m.user_id = v_uid;
  end if;
  if v_uid is null or v_app.id is null or v_name is null then
    raise exception 'Appliance not found.' using errcode = 'P0001';
  end if;

  perform 1 from public.homes where id = v_app.home_id for update;

  update public.appliances
  set is_on = false, on_by = null, on_by_name = null, on_at = null, on_until = null
  where id = v_app.id;

  select round(s.limit_amps * s.volts)::integer into v_limit_w
  from public.homes h join public.sources s on s.id = h.active_source_id
  where h.id = v_app.home_id;
  v_load_w := private.home_load_w(v_app.home_id, null);

  insert into public.home_events (home_id, kind, appliance_id, label, by_user, by_name, load_w, limit_w)
  values (v_app.home_id, 'off', v_app.id, v_app.name, v_uid, v_name, v_load_w, v_limit_w);

  return jsonb_build_object('ok', true, 'load_w', v_load_w, 'limit_w', v_limit_w);
end $$;

-- Records which source feeds the home now (the generator took over, state power came back).
create function public.switch_source(p_home uuid, p_source uuid)
  returns jsonb
  language plpgsql security definer set search_path = ''
  as $$
declare
  v_uid     text := (select auth.uid());
  v_name    text;
  v_src     public.sources%rowtype;
  v_load_w  integer;
  v_limit_w integer;
begin
  select m.name into v_name from public.home_members m
  where m.home_id = p_home and m.user_id = v_uid;
  select * into v_src from public.sources where id = p_source and home_id = p_home;
  if v_uid is null or v_name is null or v_src.id is null then
    raise exception 'Power source not found.' using errcode = 'P0001';
  end if;

  perform 1 from public.homes where id = p_home for update;

  update public.homes
  set active_source_id = p_source, source_changed_at = now(), source_changed_by = v_name
  where id = p_home;

  v_limit_w := round(v_src.limit_amps * v_src.volts)::integer;
  v_load_w := private.home_load_w(p_home, null);

  insert into public.home_events (home_id, kind, label, by_user, by_name, load_w, limit_w)
  values (p_home, 'source', v_src.label, v_uid, v_name, v_load_w, v_limit_w);

  return jsonb_build_object('ok', true, 'load_w', v_load_w, 'limit_w', v_limit_w);
end $$;

-- The server calls this with the user's own token before it sends a photo to the
-- AI model: 10 scans per user and 300 for the whole app in any 24 hours.
create function public.consume_scan()
  returns jsonb
  language plpgsql security definer set search_path = ''
  as $$
declare
  v_uid  text := (select auth.uid());
  v_mine integer;
  v_all  integer;
begin
  if v_uid is null then
    raise exception 'Sign in first.' using errcode = 'P0001';
  end if;
  select count(*) into v_mine from public.scan_log where user_id = v_uid and at > now() - interval '24 hours';
  select count(*) into v_all from public.scan_log where at > now() - interval '24 hours';
  if v_mine >= 10 then
    return jsonb_build_object('ok', false, 'reason', 'USER_LIMIT');
  end if;
  if v_all >= 300 then
    return jsonb_build_object('ok', false, 'reason', 'APP_LIMIT');
  end if;
  insert into public.scan_log (user_id) values (v_uid);
  delete from public.scan_log where at < now() - interval '7 days';
  return jsonb_build_object('ok', true, 'left', 9 - v_mine);
end $$;

revoke execute on function public.create_home(text, text, jsonb, jsonb) from public, anon;
revoke execute on function public.join_home(text, text) from public, anon;
revoke execute on function public.get_board(uuid) from public, anon;
revoke execute on function public.turn_on(uuid, integer, boolean) from public, anon;
revoke execute on function public.turn_off(uuid) from public, anon;
revoke execute on function public.switch_source(uuid, uuid) from public, anon;
revoke execute on function public.consume_scan() from public, anon;

grant execute on function public.create_home(text, text, jsonb, jsonb) to authenticated;
grant execute on function public.join_home(text, text) to authenticated;
grant execute on function public.get_board(uuid) to authenticated;
grant execute on function public.turn_on(uuid, integer, boolean) to authenticated;
grant execute on function public.turn_off(uuid) to authenticated;
grant execute on function public.switch_source(uuid, uuid) to authenticated;
grant execute on function public.consume_scan() to authenticated;
