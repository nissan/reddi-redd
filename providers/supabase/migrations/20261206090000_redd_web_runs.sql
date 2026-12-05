-- Runs started from the Reddi-REDD judge web app (issues #9, #33): one row per
-- run and one per event of its stream, so the flow view, the replay and the
-- brief all read the same stored events. Events are redacted before they are
-- written (src/events.ts) and never hold keys, keypairs or model payloads.
--
-- Same rules as provider_kit: server only, not exposed through the API. The
-- web app connects as provider_kit_app (already has a login, set by the owner)
-- and may use these two tables and nothing else here.

create schema redd_web;
revoke all on schema redd_web from public;
revoke all on schema redd_web from anon, authenticated;

create table redd_web.runs (
  id uuid primary key,
  created_at timestamptz not null default now(),
  mode text not null check (mode in ('live', 'fixture')),
  settlement text not null,
  query text not null,
  mint text,
  status text not null check (status in ('running', 'done', 'failed')),
  brief jsonb,
  charged_usdc numeric(20, 6) not null default 0
);
create index runs_recent on redd_web.runs (created_at desc);

create table redd_web.events (
  run_id uuid not null references redd_web.runs (id) on delete cascade,
  seq integer not null,
  at timestamptz not null,
  event jsonb not null,
  primary key (run_id, seq)
);

alter table redd_web.runs enable row level security;
alter table redd_web.events enable row level security;
revoke all on all tables in schema redd_web from public, anon, authenticated;

grant usage on schema redd_web to provider_kit_app;
grant select, insert, update on redd_web.runs, redd_web.events to provider_kit_app;
create policy redd_web_app_all on redd_web.runs for all to provider_kit_app using (true) with check (true);
create policy redd_web_app_all on redd_web.events for all to provider_kit_app using (true) with check (true);
