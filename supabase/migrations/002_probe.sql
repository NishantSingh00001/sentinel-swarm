alter table public.ss_progress add column if not exists probe_count int not null default 0;
