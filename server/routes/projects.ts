import { Router } from 'express';
import { authenticate } from '../lib/auth';
import { HttpError, route } from '../lib/http';
import { store, type ProjectInput, type ProjectPatch } from '../lib/store';
import { isUuid, optionalString, requireString, ValidationError } from '../lib/validate';

export const projectsRouter = Router();

function cleanName(raw: unknown): string | undefined {
  if (raw === undefined) return undefined;
  const name = requireString(raw, 'name', { max: 120 }).replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
  return name.slice(0, 120) || 'Untitled model';
}

function ensureId(id: string): string {
  if (!isUuid(id)) throw new ValidationError('Invalid project id.');
  return id;
}

projectsRouter.get(
  '/',
  route(async (req, res) => {
    const auth = await authenticate(req);
    res.json(await store.list(auth.userId));
  }),
);

projectsRouter.get(
  '/:id',
  route(async (req, res) => {
    const auth = await authenticate(req);
    const detail = await store.get(auth.userId, ensureId(String(req.params.id)));
    if (!detail) throw new HttpError('Project not found.', 404, 'not_found');
    res.json(detail);
  }),
);

projectsRouter.post(
  '/',
  route(async (req, res) => {
    const auth = await authenticate(req);
    const input: ProjectInput = {
      name: cleanName(req.body?.name),
      prompt: optionalString(req.body?.prompt, 'prompt', 4000) ?? '',
      description: optionalString(req.body?.description, 'description', 1200) ?? '',
      code: optionalString(req.body?.code, 'code', 60_000) ?? '',
      thumbnail: optionalString(req.body?.thumbnail, 'thumbnail', 400_000) ?? null,
    };
    const project = await store.create(auth.userId, input);
    res.status(201).json(project);
  }),
);

projectsRouter.patch(
  '/:id',
  route(async (req, res) => {
    const auth = await authenticate(req);
    const id = ensureId(String(req.params.id));
    const patch: ProjectPatch = {};

    if (req.body?.name !== undefined) patch.name = cleanName(req.body.name);
    if (req.body?.prompt !== undefined) patch.prompt = optionalString(req.body.prompt, 'prompt', 4000);
    if (req.body?.description !== undefined) {
      patch.description = optionalString(req.body.description, 'description', 1200);
    }
    if (req.body?.code !== undefined) patch.code = optionalString(req.body.code, 'code', 60_000);
    if (req.body?.thumbnail !== undefined) {
      patch.thumbnail = optionalString(req.body.thumbnail, 'thumbnail', 400_000) ?? null;
    }

    if (Object.keys(patch).length === 0) {
      throw new ValidationError('Nothing to update.');
    }

    const project = await store.update(auth.userId, id, patch);
    if (!project) throw new HttpError('Project not found.', 404, 'not_found');
    res.json(project);
  }),
);

projectsRouter.delete(
  '/:id',
  route(async (req, res) => {
    const auth = await authenticate(req);
    const removed = await store.remove(auth.userId, ensureId(String(req.params.id)));
    if (!removed) throw new HttpError('Project not found.', 404, 'not_found');
    res.status(204).end();
  }),
);
