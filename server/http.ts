import type { Context, MiddlewareHandler } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import type { ZodType } from 'zod';
import type { Role } from '../shared/types.ts';

export interface SessionUser {
  id: string;
  email: string;
  name: string | null;
  role: Role;
}

export type Env = { Variables: { user: SessionUser } };

/** Stops the request with a message that is safe to show to the user. */
export function fail(status: ContentfulStatusCode, message: string): never {
  throw new HTTPException(status, { message });
}

export function parse<T>(schema: ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) fail(400, result.error.issues[0]?.message ?? 'Please check what you entered.');
  return result.data;
}

export async function readJson(c: Context): Promise<unknown> {
  try {
    return await c.req.json();
  } catch {
    fail(400, 'The request could not be read.');
  }
}

/** Rejects state-changing requests that another website sends with the user's cookie. */
export function sameOrigin(): MiddlewareHandler {
  return async (c, next) => {
    if (c.req.method !== 'GET' && c.req.method !== 'HEAD') {
      const origin = c.req.header('origin');
      if (origin) {
        const host = URL.canParse(origin) ? new URL(origin).host : '';
        if (host !== c.req.header('host')) fail(403, 'This request came from another site.');
      } else if (c.req.header('sec-fetch-site') === 'cross-site') {
        fail(403, 'This request came from another site.');
      }
    }
    await next();
  };
}
