-- Sentinel Swarm: rounds, progress, secrets. Clients can only READ rounds and progress; every write goes through the ss-api edge function.
create table if not exists public.ss_rounds (
  id uuid primary key, room_key text not null check (room_key in ('ghost-vault','access-breach','payload-lab','phantom-premium','neural-overload')),
  started_at timestamptz not null default now(), ends_at timestamptz not null,
  winner uuid, winner_name text, created_by uuid not null
);
create table if not exists public.ss_secrets (round_id uuid primary key references public.ss_rounds(id) on delete cascade, salt text not null);
create table if not exists public.ss_progress (
  round_id uuid not null references public.ss_rounds(id) on delete cascade, user_id uuid not null,
  display_name text not null default 'Agent', exploit_ok boolean not null default false, fix_ok boolean not null default false,
  completed_at timestamptz, points int not null default 0, primary key (round_id, user_id)
);
create table if not exists public.ss_calls (id bigserial primary key, user_id uuid not null, at timestamptz not null default now());
create index if not exists ss_calls_user_at on public.ss_calls (user_id, at desc);
alter table public.ss_rounds enable row level security;
alter table public.ss_secrets enable row level security;   -- no policies: only the service role can read salts
alter table public.ss_progress enable row level security;
alter table public.ss_calls enable row level security;     -- no policies: service role only
create policy ss_rounds_read on public.ss_rounds for select to authenticated using (true);
create policy ss_progress_read on public.ss_progress for select to authenticated using (true);
-- Lobby realtime channel for movement and presence: any signed-in user may join "swarm:lobby" only.
create policy ss_lobby_read on realtime.messages for select to authenticated using (realtime.topic() = 'swarm:lobby');
create policy ss_lobby_write on realtime.messages for insert to authenticated with check (realtime.topic() = 'swarm:lobby');
