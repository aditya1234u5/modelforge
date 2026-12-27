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

-- Media jobs: queue for image generation. The server writes with the
-- service-role key; clients can read their own jobs.
create table if not exists public.media_jobs (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users (id) on delete cascade,
  project_id     uuid references public.projects (id) on delete set null,
  type           text not null default 'image_generation'
                 check (type in ('image_generation', 'image_to_cad', 'mesh_generation')),
  prompt         text not null default '',
  options        jsonb not null default '{}'::jsonb,
  input_images   jsonb not null default '[]'::jsonb,
  status         text not null default 'queued'
                 check (status in ('queued', 'processing', 'uploading', 'complete', 'failed')),
  progress       integer not null default 0,
  status_message text,
  result_urls    jsonb,
  error          text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  completed_at   timestamptz,
  failed_at      timestamptz
);

create index if not exists media_jobs_user_created_idx
  on public.media_jobs (user_id, created_at desc);

alter table public.media_jobs enable row level security;

drop policy if exists "media jobs are owned by their user" on public.media_jobs;
create policy "media jobs are owned by their user"
  on public.media_jobs for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
