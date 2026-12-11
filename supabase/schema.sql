-- Q-Pass database. Paste all of this into Supabase: SQL Editor > New query > Run.
-- Safe to run again: it only creates what's missing and replaces the functions.

create table if not exists events (
  name        text primary key check (name ~ '^[A-Za-z0-9 -]{1,40}$'),
  date        text not null default '',
  venue       text not null default '',
  details     text not null default '',
  ticket_from text not null,
  ticket_to   text not null,
  status      text not null default 'open' check (status in ('open', 'closed')),
  created_at  timestamptz not null default now()
);

create table if not exists tickets (
  event         text not null references events(name) on delete cascade,
  ticket        text not null,
  name          text not null default '',
  info          text not null default '',
  notes         text not null default '',
  checked_in_at timestamptz,
  checked_in_by text not null default '',
  method        text not null default '' check (method in ('', 'QR', 'manual')),
  primary key (event, ticket)
);

-- Ticket numbers: at least 4 digits (0057), up to 9, no extra leading zeros (12345, not 012345).
-- Events with categories put the category letter in front: A0057, K12345.
-- Tickets made while ids had a dash (A-0001) lose it: A0001. Old QR codes with the dash still scan at their event.
-- All or nothing, so the check is never left off.
begin;
alter table tickets drop constraint if exists tickets_ticket_check;
update tickets set ticket = regexp_replace(ticket, '^([A-Z])-', '\1') where ticket ~ '^[A-Z]-';
alter table tickets add constraint tickets_ticket_check check (ticket ~ '^[A-Z]?(\d{4}|[1-9]\d{4,8})$');
commit;

-- Ticket categories (Adults · A, Kids · K…): [{ "name", "letter", "from", "to" }]. Empty for a plain event.
alter table events add column if not exists categories jsonb not null default '[]';

-- Extra guest columns the admin names per event (Phone, Table no.): [{ "id": "c1", "name": "Phone" }].
-- Each ticket keeps their values by id: { "c1": "0917…" }, so renaming a column keeps what was typed.
alter table events  add column if not exists columns jsonb not null default '[]';
alter table tickets add column if not exists extra   jsonb not null default '{}';

-- Seating: tables on the event's floor plan: [{ "id": "t1", "name": "4", "shape": "round", "seats": 10, "x": 0.5, "y": 0.5 }].
-- Each ticket keeps its table by id, so renaming or moving a table keeps the guests seated.
alter table events  add column if not exists tables   jsonb not null default '[]';
-- The floor plan's size in rooms: {"w": 1, "h": 1} is the normal plan; Extend right / down grow it in half steps up to 3.
alter table events  add column if not exists room     jsonb not null default '{"w": 1, "h": 1}';
-- The raffle display's background (Raffle → Background): null is the built-in look, else
-- {"kind":"color","color":"#..."}, {"kind":"pattern","pattern":"dots","color":"#..."} or {"kind":"image","url":"...","path":"..."}.
alter table events  add column if not exists raffle_bg jsonb;
-- The raffle display's colors (same picker): {"text": "#...", "tile": "#...", "digit": "#..."}; a color left out, or null, follows the app theme.
alter table events  add column if not exists raffle_colors jsonb;
alter table tickets add column if not exists table_id text  not null default '';

create table if not exists log (
  id         bigint generated always as identity primary key,
  time       timestamptz not null default now(),
  event      text not null,
  ticket     text not null default '',
  result     text not null,
  staff_name text not null default '',
  staff_role text not null default '',
  method     text not null default ''
);
create index if not exists log_event_id on log (event, id desc);
update log set ticket = regexp_replace(ticket, '^([A-Z])-', '\1') where ticket ~ '^[A-Z]-'; -- A-0001 → A0001, as in tickets
-- Events split before add_category renamed the log too: their check-ins from before the split still say 0057.
-- The tickets they had became the first ticket type, so those rows get its letter. Safe to run again (only bare numbers change).
update log l set ticket = (e.categories->0->>'letter') || l.ticket
  from events e
  where l.event = e.name and e.categories <> '[]'::jsonb and l.ticket ~ '^\d'
    and l.result in ('checked_in', 'already_checked_in', 'undone');

-- Only the app's server (service_role key) may read or write. Browsers using the public key get nothing.
-- Newer Supabase projects don't grant table access automatically, so grant it to the server role only.
grant select, insert, update, delete on events, tickets, log to service_role;
grant usage, select on all sequences in schema public to service_role;
revoke all on events, tickets, log from anon, authenticated;
alter table events  enable row level security;
alter table tickets enable row level security;
alter table log     enable row level security;

-- One atomic step: mark the ticket checked in if it's still free, and log the attempt.
-- Returns the ticket as it was BEFORE this scan, or null if the ticket doesn't exist,
-- or {"blocked": "missing"} / {"blocked": "closed"} when the event was deleted or is closed (checked here, so a scan is one trip).
create or replace function check_in(p_event text, p_ticket text, p_staff_name text, p_staff_role text, p_method text)
returns json language plpgsql security definer set search_path = public as $$
declare
  before tickets%rowtype;
  st text;
  res text;
begin
  select status into st from events where name = p_event;
  if not found then
    return json_build_object('blocked', 'missing');
  end if;
  if st = 'closed' then
    insert into log (event, ticket, result, staff_name, staff_role, method)
      values (p_event, p_ticket, 'event_closed', p_staff_name, p_staff_role, p_method);
    return json_build_object('blocked', 'closed');
  end if;
  select * into before from tickets where event = p_event and ticket = p_ticket for update;
  if not found then
    res := 'not_found';
  elsif before.checked_in_at is not null then
    res := 'already_checked_in';
  else
    res := 'checked_in';
    update tickets set checked_in_at = now(), checked_in_by = p_staff_name, method = p_method
      where event = p_event and ticket = p_ticket;
  end if;
  insert into log (event, ticket, result, staff_name, staff_role, method)
    values (p_event, p_ticket, res, p_staff_name, p_staff_role, p_method);
  if res = 'not_found' then return null; end if;
  -- Added to the ticket as it was: the name's tickets (a family: total / here, after this scan) and the event's
  -- check-ins, so the door needs no second request. Older app versions ignore the extra fields.
  return (row_to_json(before)::jsonb || jsonb_build_object(
    'group_total', (select count(*) from tickets t where t.event = p_event and before.name <> ''
                      and lower(regexp_replace(trim(t.name), '\s+', ' ', 'g')) = lower(regexp_replace(trim(before.name), '\s+', ' ', 'g'))),
    'group_here',  (select count(*) from tickets t where t.event = p_event and before.name <> '' and t.checked_in_at is not null
                      and lower(regexp_replace(trim(t.name), '\s+', ' ', 'g')) = lower(regexp_replace(trim(before.name), '\s+', ' ', 'g'))),
    'event_checked_in', (select count(*) from tickets t where t.event = p_event and t.checked_in_at is not null),
    -- The guest's table name (the app shows it so the door can point them to their seat); '' when unseated.
    'table_name', coalesce((select t->>'name' from events e, jsonb_array_elements(e.tables) t
                      where e.name = p_event and t->>'id' = before.table_id and before.table_id <> '' limit 1), '')
  ))::json;
end $$;

-- Everything the dashboard shows, in one round trip.
create or replace function dashboard(p_event text)
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'total',          (select count(*) from tickets where event = p_event),
    'named',          (select count(*) from tickets where event = p_event and name <> ''),
    'namedCheckedIn', (select count(*) from tickets where event = p_event and name <> '' and checked_in_at is not null),
    'checkedIn',      (select count(*) from tickets where event = p_event and checked_in_at is not null),
    'perStaff', coalesce((
      select json_agg(json_build_object('name', checked_in_by, 'count', n) order by n desc)
      from (select checked_in_by, count(*) n from tickets
            where event = p_event and checked_in_at is not null group by checked_in_by) s), '[]'::json),
    'recent', coalesce((
      select json_agg(json_build_object(
        'time', time, 'event', event, 'ticket', ticket, 'result', result,
        'staffName', staff_name, 'staffRole', staff_role, 'method', method) order by id desc)
      from (select * from log where event = p_event order by id desc limit 30) l), '[]'::json)
  )
$$;

-- Adds a ticket category and its tickets, in one step. On a plain event, p_existing names the tickets it already has:
-- they are renamed 0001 → A0001 in the same step, keeping names and check-ins, so a scan never sees half of it.
create or replace function add_category(p_event text, p_category jsonb, p_existing jsonb default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  cats jsonb;
begin
  select categories into cats from events where name = p_event for update;
  if not found then raise exception 'Event not found'; end if;
  if p_existing is not null then
    if cats <> '[]'::jsonb then raise exception 'This event already has ticket types.'; end if;
    update tickets set ticket = (p_existing->>'letter') || ticket where event = p_event and ticket !~ '^[A-Z]';
    -- The scan log follows, so the Desk still finds names for scans made before the split.
    update log set ticket = (p_existing->>'letter') || ticket
      where event = p_event and ticket ~ '^\d' and result in ('checked_in', 'already_checked_in', 'undone');
    cats := jsonb_build_array(p_existing);
  end if;
  -- Checked again here, inside the lock: two admins adding the same letter at once can't both win.
  if exists (select 1 from jsonb_array_elements(cats) c where c->>'letter' = p_category->>'letter') then
    raise exception 'Letter % is already used.', p_category->>'letter';
  end if;
  update events set categories = cats || jsonb_build_array(p_category) where name = p_event;
  insert into tickets (event, ticket)
    select p_event, (p_category->>'letter') || lpad(n::text, greatest(4, length(n::text)), '0')
    from generate_series((p_category->>'from')::int, (p_category->>'to')::int) n;
end $$;

revoke all on function check_in(text, text, text, text, text) from public, anon, authenticated;
revoke all on function dashboard(text) from public, anon, authenticated;
grant execute on function check_in(text, text, text, text, text) to service_role;
grant execute on function dashboard(text) to service_role;
revoke all on function add_category(text, jsonb, jsonb) from public, anon, authenticated;
grant execute on function add_category(text, jsonb, jsonb) to service_role;

-- Saves an event's extra guest columns and, in the same step, deletes the values of columns no longer listed.
create or replace function set_columns(p_event text, p_columns jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  gone text[];
begin
  -- Lock the event first: two admins saving at once take turns, and each removes values by the list it replaces.
  perform 1 from events where name = p_event for update;
  select coalesce(array_agg(c->>'id'), '{}') into gone
    from events e, jsonb_array_elements(e.columns) c
    where e.name = p_event and not exists (select 1 from jsonb_array_elements(p_columns) n where n->>'id' = c->>'id');
  update events set columns = p_columns where name = p_event;
  if cardinality(gone) > 0 then
    update tickets set extra = extra - gone where event = p_event and extra ?| gone;
  end if;
end $$;

-- Merges extra column values into one ticket, so two admins editing different columns don't overwrite each other.
-- Only columns the event still has: a page left open since a column was removed can't put its values back.
-- Null (not found) when the ticket doesn't exist.
create or replace function set_ticket_extra(p_event text, p_ticket text, p_values jsonb)
returns boolean language sql security definer set search_path = public as $$
  update tickets set extra = extra || coalesce((
    select jsonb_object_agg(v.key, v.value)
    from jsonb_each(p_values) v
    where exists (select 1 from events e, jsonb_array_elements(e.columns) c where e.name = p_event and c->>'id' = v.key)
  ), '{}')
  where event = p_event and ticket = p_ticket returning true;
$$;

revoke all on function set_columns(text, jsonb) from public, anon, authenticated;
grant execute on function set_columns(text, jsonb) to service_role;
revoke all on function set_ticket_extra(text, text, jsonb) from public, anon, authenticated;
grant execute on function set_ticket_extra(text, text, jsonb) to service_role;

-- Edit details on an event with ticket types, in one step: renames types, adds or removes tickets at the end of each
-- (p_changes: [{ "letter", "name"?, "change"? }]), and adds a new type (p_new). Removing refuses tickets that are given
-- or checked in, and nothing is saved then. The event row is locked, so two admins saving at once take turns.
create or replace function change_categories(p_event text, p_changes jsonb, p_new jsonb default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  cats jsonb;
  ch jsonb;
  c jsonb;
  i int;
  n int;
  old_to int;
  new_to int;
  l text;
  used text;
begin
  select categories into cats from events where name = p_event for update;
  if not found then raise exception 'Event not found'; end if;

  for ch in select value from jsonb_array_elements(p_changes) loop
    l := ch->>'letter';
    i := null; -- select … into keeps the last loop's value when nothing matches
    select (t.ord - 1)::int into i from jsonb_array_elements(cats) with ordinality t(v, ord) where t.v->>'letter' = l;
    if i is null then raise exception 'Ticket type % isn’t on this event. Reload the page.', l; end if;
    c := cats->i;
    -- Delete the whole type: only when none of its tickets is given or checked in. Its letter is then free.
    if coalesce((ch->>'delete')::boolean, false) then
      -- Lock them first: a ticket being given out right now waits, so the check below sees it.
      perform 1 from tickets
        where event = p_event
          and ticket in (select l || lpad(k::text, greatest(4, length(k::text)), '0') from generate_series((c->>'from')::int, (c->>'to')::int) k)
        for update;
      select string_agg(ticket, ', ' order by ticket) into used from (
        select ticket from tickets
        where event = p_event and (name <> '' or checked_in_at is not null)
          and ticket in (select l || lpad(k::text, greatest(4, length(k::text)), '0') from generate_series((c->>'from')::int, (c->>'to')::int) k)
        order by ticket limit 5
      ) u;
      if used is not null then
        raise exception 'Can’t delete %: % given or checked in. Clear them first.', c->>'name', used;
      end if;
      delete from tickets
        where event = p_event
          and ticket in (select l || lpad(k::text, greatest(4, length(k::text)), '0') from generate_series((c->>'from')::int, (c->>'to')::int) k);
      cats := cats - i;
      continue;
    end if;
    if ch ? 'name' then c := jsonb_set(c, '{name}', ch->'name'); end if;
    n := coalesce((ch->>'change')::int, 0);
    old_to := (c->>'to')::int;
    new_to := old_to + n;
    if n > 0 then
      insert into tickets (event, ticket)
        select p_event, l || lpad(k::text, greatest(4, length(k::text)), '0') from generate_series(old_to + 1, new_to) k
        on conflict do nothing;
    elsif n < 0 then
      if new_to < (c->>'from')::int then
        raise exception '% has % tickets; keep at least one.', c->>'name', old_to - (c->>'from')::int + 1;
      end if;
      perform 1 from tickets
        where event = p_event
          and ticket in (select l || lpad(k::text, greatest(4, length(k::text)), '0') from generate_series(new_to + 1, old_to) k)
        for update;
      select string_agg(ticket, ', ' order by ticket) into used from (
        select ticket from tickets
        where event = p_event and (name <> '' or checked_in_at is not null)
          and ticket in (select l || lpad(k::text, greatest(4, length(k::text)), '0') from generate_series(new_to + 1, old_to) k)
        order by ticket limit 5
      ) u;
      if used is not null then
        raise exception 'Can’t remove from %: % given or checked in. Clear them first, or remove fewer.', c->>'name', used;
      end if;
      delete from tickets
        where event = p_event
          and ticket in (select l || lpad(k::text, greatest(4, length(k::text)), '0') from generate_series(new_to + 1, old_to) k);
    end if;
    if n <> 0 then c := jsonb_set(c, '{to}', to_jsonb(lpad(new_to::text, greatest(4, length(new_to::text)), '0'))); end if;
    cats := jsonb_set(cats, array[i::text], c);
  end loop;

  if p_new is not null then
    if exists (select 1 from jsonb_array_elements(cats) x where x->>'letter' = p_new->>'letter') then
      raise exception 'Letter % is already used.', p_new->>'letter';
    end if;
    cats := cats || jsonb_build_array(p_new);
    insert into tickets (event, ticket)
      select p_event, (p_new->>'letter') || lpad(k::text, greatest(4, length(k::text)), '0')
      from generate_series((p_new->>'from')::int, (p_new->>'to')::int) k;
  end if;

  if jsonb_array_length(cats) = 0 then raise exception 'Keep at least one ticket type.'; end if;
  if (select sum((x->>'to')::int - (x->>'from')::int + 1) from jsonb_array_elements(cats) x) > 10000 then
    raise exception 'An event can have up to 10,000 tickets.';
  end if;
  update events set categories = cats where name = p_event;
end $$;

revoke all on function change_categories(text, jsonb, jsonb) from public, anon, authenticated;
grant execute on function change_categories(text, jsonb, jsonb) to service_role;

-- The Team list: who has signed in (one row per name, any capitals). The super admin removes people to tidy it:
-- removed_at hides them (also from the Desk's per-volunteer list) and ends sessions started before it. Signing in again clears it.
create table if not exists people (
  name_key     text primary key,
  name         text not null,
  role         text not null default '',
  signed_in_at timestamptz,
  removed_at   timestamptz
);
grant select, insert, update, delete on people to service_role;
revoke all on people from anon, authenticated;
alter table people enable row level security;

-- Everyone who signed in or scanned, not removed, most recently active first (latest sign-in or scan).
create or replace function team_list()
returns json language sql stable security definer set search_path = public as $$
  with seen as (
    select lower(regexp_replace(trim(staff_name), '\s+', ' ', 'g')) as k, max(staff_name) as name, max(staff_role) as role, max(time) as last_scan
    from log where trim(staff_name) <> '' group by 1
  )
  select coalesce(json_agg(t order by t.last_active desc nulls last), '[]'::json) from (
    select coalesce(p.name, trim(s.name)) as name, coalesce(nullif(p.role, ''), s.role, '') as role,
           greatest(p.signed_in_at, s.last_scan) as last_active
    from people p full join seen s on s.k = p.name_key
    where p.removed_at is null
  ) t;
$$;
revoke all on function team_list() from public, anon, authenticated;
grant execute on function team_list() to service_role;

-- Saves an event's tables and, in the same step, unseats guests whose table is no longer listed.
create or replace function set_tables(p_event text, p_tables jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  gone text[];
begin
  -- Lock the event first: two admins saving at once take turns, and each unseats by the list it replaces.
  perform 1 from events where name = p_event for update;
  select coalesce(array_agg(t->>'id'), '{}') into gone
    from events e, jsonb_array_elements(e.tables) t
    where e.name = p_event and not exists (select 1 from jsonb_array_elements(p_tables) n where n->>'id' = t->>'id');
  update events set tables = p_tables where name = p_event;
  if cardinality(gone) > 0 then
    update tickets set table_id = '' where event = p_event and table_id = any(gone);
  end if;
end $$;

revoke all on function set_tables(text, jsonb) from public, anon, authenticated;
grant execute on function set_tables(text, jsonb) to service_role;

-- Raffle: winners drawn at random from an event's checked-in tickets.
-- Undo and Redraw delete the row (the ticket is back in the draw); Remove keeps it with removed = true (out of the raffle).
create table if not exists raffle_winners (
  id        bigint generated always as identity primary key,
  event     text not null,
  ticket    text not null,
  show_name boolean not null default true,
  removed   boolean not null default false,
  drawn_at  timestamptz not null default now(),
  drawn_by  text not null default '',
  unique (event, ticket),
  -- on update: splitting an event into ticket types renames 0057 → A0057, and the win follows.
  foreign key (event, ticket) references tickets (event, ticket) on delete cascade on update cascade
);
grant select, insert, update, delete on raffle_winners to service_role;
revoke all on raffle_winners from anon, authenticated;
alter table raffle_winners enable row level security;

-- Draws one winner. p_redraw: a winner to put back in the draw first, in the same step.
-- Returns {"ticket"}, or null when every checked-in ticket has already been drawn.
create or replace function raffle_draw(p_event text, p_show_name boolean, p_staff_name text, p_redraw bigint default null)
returns json language plpgsql security definer set search_path = public as $$
declare
  pick text;
begin
  -- One draw at a time per event: two admins pressing Draw together take turns.
  perform 1 from events where name = p_event for update;
  if not found then raise exception 'Event not found'; end if;
  if p_redraw is not null then
    delete from raffle_winners where id = p_redraw and event = p_event and not removed;
  end if;
  -- The display spins for about 5 seconds; a second draw inside that would cut it short.
  if exists (select 1 from raffle_winners where event = p_event and not removed and drawn_at > now() - interval '6 seconds') then
    raise exception 'The last draw is still showing. Try again in a few seconds.';
  end if;
  -- Every checked-in ticket still in the draw has the same chance. gen_random_uuid() draws from the server's
  -- secure random source, which random() doesn't, so the pick can't be predicted from earlier draws.
  select t.ticket into pick from tickets t
    where t.event = p_event and t.checked_in_at is not null
      and not exists (select 1 from raffle_winners w where w.event = t.event and w.ticket = t.ticket)
    order by gen_random_uuid() limit 1;
  if pick is null then return null; end if;
  insert into raffle_winners (event, ticket, show_name, drawn_by) values (p_event, pick, p_show_name, p_staff_name);
  return json_build_object('ticket', pick);
end $$;

-- The raffle page and the display: winners newest first (with who drew them), how many checked-in tickets are
-- still in the draw, and how many checked in at all (the Raffle page's summary).
create or replace function raffle_state(p_event text)
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'left', (select count(*) from tickets t where t.event = p_event and t.checked_in_at is not null
              and not exists (select 1 from raffle_winners w where w.event = t.event and w.ticket = t.ticket)),
    'checkedIn', (select count(*) from tickets t where t.event = p_event and t.checked_in_at is not null),
    'background', (select raffle_bg from events where name = p_event),
    'colors', (select raffle_colors from events where name = p_event),
    'winners', coalesce((select json_agg(json_build_object('id', w.id, 'ticket', w.ticket, 'name', t.name,
                 'showName', w.show_name, 'removed', w.removed, 'drawnAt', w.drawn_at, 'drawnBy', w.drawn_by) order by w.id desc)
               from raffle_winners w join tickets t on t.event = w.event and t.ticket = w.ticket
               where w.event = p_event), '[]'::json)
  )
$$;

revoke all on function raffle_draw(text, boolean, text, bigint) from public, anon, authenticated;
grant execute on function raffle_draw(text, boolean, text, bigint) to service_role;
revoke all on function raffle_state(text) from public, anon, authenticated;
grant execute on function raffle_state(text) to service_role;

-- App-wide settings, one row per key. theme: the color theme the super admin picks in Settings; app: the rest of Settings
-- (church name and logo, font, larger text, door and raffle defaults; see src/lib/settings.ts). theme looks like
-- {"preset": "sky", "accent": "#7dd3fc", "primary": "#1e3a5f"}. No row: the built-in lime look.
create table if not exists settings (
  key   text primary key,
  value jsonb not null
);
grant select, insert, update, delete on settings to service_role;
revoke all on settings from anon, authenticated;
alter table settings enable row level security;

-- Raffle background images (Raffle → Background → Your image). Public so the display screen can load them;
-- only the app (service_role) uploads or deletes. Images are shrunk in the browser to under 1 MB first.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('raffle-backgrounds', 'raffle-backgrounds', true, 4194304, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- The church logo from Settings (shown in place of the Q-Pass mark). Public like the raffle images; only the app uploads.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('branding', 'branding', true, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
