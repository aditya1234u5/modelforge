import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import type { Project, ProjectDetail, ProjectSummary, ProjectVersion } from '../../src/types';
import { env } from '../env';
import { supabaseAdmin } from './auth';
import { HttpError } from './http';

export interface ProjectInput {
  name?: string;
  prompt?: string;
  description?: string;
  code?: string;
  thumbnail?: string | null;
}

export interface ProjectPatch {
  name?: string;
  prompt?: string;
  description?: string;
  code?: string;
  thumbnail?: string | null;
}

export interface ProjectStore {
  readonly kind: 'supabase' | 'local';
  list(userId: string): Promise<ProjectSummary[]>;
  get(userId: string, id: string): Promise<ProjectDetail | null>;
  create(userId: string, input: ProjectInput): Promise<Project>;
  update(userId: string, id: string, patch: ProjectPatch): Promise<Project | null>;
  remove(userId: string, id: string): Promise<boolean>;
}

const MAX_VERSIONS = 25;

/* ------------------------------------------------------------------ local */

interface LocalDb {
  projects: Array<Project & { userId: string }>;
  versions: Array<ProjectVersion & { userId: string; projectId: string }>;
}

const dbPath = resolve(process.cwd(), 'data/local-projects.json');
let queue: Promise<unknown> = Promise.resolve();

function withLock<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task, task);
  queue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

async function readDb(): Promise<LocalDb> {
  try {
    const raw = await readFile(dbPath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<LocalDb>;
    return { projects: parsed.projects ?? [], versions: parsed.versions ?? [] };
  } catch {
    return { projects: [], versions: [] };
  }
}

async function writeDb(db: LocalDb): Promise<void> {
  await mkdir(dirname(dbPath), { recursive: true });
  const tmp = `${dbPath}.${process.pid}.tmp`;
  await writeFile(tmp, JSON.stringify(db, null, 2), 'utf8');
  await rename(tmp, dbPath);
}

const localStore: ProjectStore = {
  kind: 'local',

  async list(userId) {
    return withLock(async () => {
      const db = await readDb();
      return db.projects
        .filter((p) => p.userId === userId)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .slice(0, 60)
        .map(toSummary);
    });
  },

  async get(userId, id) {
    return withLock(async () => {
      const db = await readDb();
      const project = db.projects.find((p) => p.id === id && p.userId === userId);
      if (!project) return null;
      const versions = db.versions
        .filter((v) => v.projectId === id && v.userId === userId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, MAX_VERSIONS)
        .map(({ id: versionId, code, prompt, createdAt }) => ({ id: versionId, code, prompt, createdAt }));
      return { project: stripInternal(project), versions };
    });
  },

  async create(userId, input) {
    return withLock(async () => {
      const db = await readDb();
      const now = new Date().toISOString();
      const project: Project & { userId: string } = {
        id: randomUUID(),
        userId,
        name: input.name?.trim() || 'Untitled model',
        prompt: input.prompt ?? '',
        description: input.description ?? '',
        code: input.code ?? '',
        thumbnail: input.thumbnail ?? null,
        createdAt: now,
        updatedAt: now,
      };
      db.projects.push(project);
      if (input.code) {
        db.versions.push({
          id: randomUUID(),
          projectId: project.id,
          userId,
          code: input.code,
          prompt: project.prompt,
          createdAt: now,
        });
      }
      await writeDb(db);
      return stripInternal(project);
    });
  },

  async update(userId, id, patch) {
    return withLock(async () => {
      const db = await readDb();
      const project = db.projects.find((p) => p.id === id && p.userId === userId);
      if (!project) return null;

      if (patch.name !== undefined) project.name = patch.name;
      if (patch.prompt !== undefined) project.prompt = patch.prompt;
      if (patch.description !== undefined) project.description = patch.description;
      if (patch.thumbnail !== undefined) project.thumbnail = patch.thumbnail;
      const codeChanged = patch.code !== undefined && patch.code !== project.code;
      if (patch.code !== undefined) project.code = patch.code;
      project.updatedAt = new Date().toISOString();

      if (codeChanged && project.code) {
        db.versions.push({
          id: randomUUID(),
          projectId: project.id,
          userId,
          code: project.code,
          prompt: project.prompt,
          createdAt: project.updatedAt,
        });
        const all = db.versions
          .filter((v) => v.projectId === project.id)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        const keep = new Set(all.slice(0, MAX_VERSIONS).map((v) => v.id));
        db.versions = db.versions.filter((v) => v.projectId !== project.id || keep.has(v.id));
      }

      await writeDb(db);
      return stripInternal(project);
    });
  },

  async remove(userId, id) {
    return withLock(async () => {
      const db = await readDb();
      const project = db.projects.find((p) => p.id === id && p.userId === userId);
      if (!project) return false;
      db.projects = db.projects.filter((p) => !(p.id === id && p.userId === userId));
      db.versions = db.versions.filter((v) => v.projectId !== id);
      await writeDb(db);
      return true;
    });
  },
};

function stripInternal(row: Project & { userId: string }): Project {
  const { userId: _userId, ...rest } = row;
  return rest;
}

function toSummary(row: Project & { userId: string }): ProjectSummary {
  return {
    id: row.id,
    name: row.name,
    prompt: row.prompt,
    thumbnail: row.thumbnail,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/* --------------------------------------------------------------- supabase */

interface ProjectRow {
  id: string;
  name: string;
  prompt: string | null;
  description: string | null;
  code: string | null;
  thumbnail: string | null;
  created_at: string;
  updated_at: string;
}

function mapRow(row: ProjectRow): Project {
  return {
    id: row.id,
    name: row.name,
    prompt: row.prompt ?? '',
    description: row.description ?? '',
    code: row.code ?? '',
    thumbnail: row.thumbnail ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const SELECT = 'id,name,prompt,description,code,thumbnail,created_at,updated_at';

function fail(error: { message: string } | null, context: string): never {
  throw new HttpError(`Database error while ${context}: ${error?.message ?? 'unknown error'}`, 500, 'database');
}

const supabaseStore: ProjectStore = {
  kind: 'supabase',

  async list(userId) {
    const { data, error } = await supabaseAdmin()
      .from('projects')
      .select(SELECT)
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })
      .limit(60);
    if (error) fail(error, 'listing projects');
    return (data as ProjectRow[]).map((row) => {
      const project = mapRow(row);
      return {
        id: project.id,
        name: project.name,
        prompt: project.prompt,
        thumbnail: project.thumbnail,
        createdAt: project.createdAt,
        updatedAt: project.updatedAt,
      };
    });
  },

  async get(userId, id) {
    const { data, error } = await supabaseAdmin()
      .from('projects')
      .select(SELECT)
      .eq('user_id', userId)
      .eq('id', id)
      .maybeSingle();
    if (error) fail(error, 'loading the project');
    if (!data) return null;

    const { data: versions, error: versionError } = await supabaseAdmin()
      .from('project_versions')
      .select('id,code,prompt,created_at')
      .eq('user_id', userId)
      .eq('project_id', id)
      .order('created_at', { ascending: false })
      .limit(MAX_VERSIONS);
    if (versionError) fail(versionError, 'loading project history');

    return {
      project: mapRow(data as ProjectRow),
      versions: (versions ?? []).map((v) => ({
        id: v.id as string,
        code: v.code as string,
        prompt: (v.prompt as string) ?? '',
        createdAt: v.created_at as string,
      })),
    };
  },

  async create(userId, input) {
    const { data, error } = await supabaseAdmin()
      .from('projects')
      .insert({
        user_id: userId,
        name: input.name?.trim() || 'Untitled model',
        prompt: input.prompt ?? '',
        description: input.description ?? '',
        code: input.code ?? '',
        thumbnail: input.thumbnail ?? null,
      })
      .select(SELECT)
      .single();
    if (error) fail(error, 'creating the project');
    const project = mapRow(data as ProjectRow);
    if (project.code) {
      await supabaseAdmin().from('project_versions').insert({
        project_id: project.id,
        user_id: userId,
        code: project.code,
        prompt: project.prompt,
      });
    }
    return project;
  },

  async update(userId, id, patch) {
    const { data: existing, error: readError } = await supabaseAdmin()
      .from('projects')
      .select(SELECT)
      .eq('user_id', userId)
      .eq('id', id)
      .maybeSingle();
    if (readError) fail(readError, 'loading the project');
    if (!existing) return null;
    const current = mapRow(existing as ProjectRow);

    const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (patch.name !== undefined) update.name = patch.name;
    if (patch.prompt !== undefined) update.prompt = patch.prompt;
    if (patch.description !== undefined) update.description = patch.description;
    if (patch.code !== undefined) update.code = patch.code;
    if (patch.thumbnail !== undefined) update.thumbnail = patch.thumbnail;

    const { data, error } = await supabaseAdmin()
      .from('projects')
      .update(update)
      .eq('user_id', userId)
      .eq('id', id)
      .select(SELECT)
      .single();
    if (error) fail(error, 'saving the project');

    if (patch.code !== undefined && patch.code !== current.code && patch.code) {
      await supabaseAdmin().from('project_versions').insert({
        project_id: id,
        user_id: userId,
        code: patch.code,
        prompt: patch.prompt ?? current.prompt,
      });
    }
    return mapRow(data as ProjectRow);
  },

  async remove(userId, id) {
    const { error, count } = await supabaseAdmin()
      .from('projects')
      .delete({ count: 'exact' })
      .eq('user_id', userId)
      .eq('id', id);
    if (error) fail(error, 'deleting the project');
    return (count ?? 0) > 0;
  },
};

export const store: ProjectStore = env.supabase.configured ? supabaseStore : localStore;
