-- "The board said wait": someone tapped an appliance that does not fit and the board
-- showed why. The app calls this at that moment so the History tab can count how often
-- the limit made the home wait. Nothing is switched.
--
-- The home is asked again here, because a phone's copy of the board can be a few seconds
-- old: {"ok": true} means there is room after all (nothing is recorded, the app reloads
-- the board); {"ok": false, ...} carries the numbers of the home itself.
create function public.note_wait(p_appliance uuid)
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

  select round(s.limit_amps * s.volts)::integer into v_limit_w
  from public.homes h join public.sources s on s.id = h.active_source_id
  where h.id = v_app.home_id;

  v_load_w := private.home_load_w(v_app.home_id, v_app.id);

  if v_limit_w is null or v_load_w + v_app.watts <= v_limit_w then
    return jsonb_build_object('ok', true);
  end if;

  insert into public.home_events (home_id, kind, appliance_id, label, by_user, by_name, load_w, limit_w)
  values (v_app.home_id, 'refused', v_app.id, v_app.name, v_uid, v_name, v_load_w + v_app.watts, v_limit_w);

  return jsonb_build_object('ok', false, 'load_w', v_load_w, 'watts', v_app.watts, 'limit_w', v_limit_w);
end $$;

revoke execute on function public.note_wait(uuid) from public, anon;
grant execute on function public.note_wait(uuid) to authenticated;
