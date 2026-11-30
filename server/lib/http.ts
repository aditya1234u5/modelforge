import type { NextFunction, Request, RequestHandler, Response } from 'express';

export class HttpError extends Error {
  constructor(
    message: string,
    public status = 500,
    public code = 'error',
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

/** Express 5 forwards rejected promises, but this keeps typings explicit. */
export function route(handler: (req: Request, res: Response) => Promise<unknown>): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    handler(req, res).catch(next);
  };
}
