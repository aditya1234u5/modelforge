-- ModelForge schema. Paste into the Supabase SQL editor, then reload the app.
-- The server uses the service-role key and scopes every query by user_id;
-- these policies additionally protect direct client access with the anon key.

create table if not exists public.projects (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  name        text not null default 'Untitled model',
  prompt      text not null default '',
  description text not null default '',
  code        text not null default '',
  thumbnail   text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists projects_user_updated_idx
  on public.projects (user_id, updated_at desc);

create table if not exists public.project_versions (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references public.projects (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  code        text not null,
  prompt      text not null default '',
  created_at  timestamptz not null default now()
);

create index if not exists project_versions_project_idx
  on public.project_versions (project_id, created_at desc);

alter table public.projects enable row level security;
alter table public.project_versions enable row level security;

drop policy if exists "projects are owned by their user" on public.projects;
create policy "projects are owned by their user"
  on public.projects for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "versions are owned by their user" on public.project_versions;
create policy "versions are owned by their user"
  on public.project_versions for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Existing installs: add the description column if it is missing.
alter table public.projects add column if not exists description text not null default '';
