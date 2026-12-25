import { createHash } from 'crypto';
import {
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';

const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const ACTOR_FIELDS = [
  'actorUserId',
  'userId',
  'senderId',
  'createdById',
  'uploadedById',
] as const;

export const RATE_LIMIT_MESSAGE =
  'Too many requests. Please wait a moment before trying again.';

/** POST /api/tickets/:id/messages */
export function isChatMessageRequest(
  method: string | undefined,
  url: string | undefined,
): boolean {
  if (method?.toUpperCase() !== 'POST') return false;
  const path = (url ?? '').split('?')[0] ?? '';
  return /\/tickets\/[^/]+\/messages$/.test(path);
}

/**
 * Stricter bucket for upload-heavy and future auth routes.
 * GET remains unlimited via shouldSkip.
 */
export function isOnboardingPublicWrite(
  method: string | undefined,
  url: string | undefined,
): boolean {
  const verb = method?.toUpperCase() ?? '';
  if (READ_METHODS.has(verb)) return false;
  const path = (url ?? '').split('?')[0] ?? '';
  return /\/onboarding\/public\//.test(path);
}

export function isStrictRateLimitedRequest(
  method: string | undefined,
  url: string | undefined,
): boolean {
  const verb = method?.toUpperCase() ?? '';
  if (READ_METHODS.has(verb)) return false;
  const path = (url ?? '').split('?')[0] ?? '';

  // Future Google OAuth / session routes
  if (/\/auth(\/|$)/.test(path)) return true;

  // Multipart + data-URL upload surfaces
  if (/\/users\/import$/.test(path) && verb === 'POST') return true;
  if (/\/users\/[^/]+\/profile$/.test(path) && verb === 'PATCH') return true;
  if (/\/letters$/.test(path) && verb === 'POST') return true;
  if (/\/salary-slips$/.test(path) && verb === 'POST') return true;
  if (/\/settings$/.test(path) && (verb === 'PATCH' || verb === 'PUT'))
    return true;
  if (/\/policies$/.test(path) && verb === 'POST') return true;
  if (/\/news$/.test(path) && verb === 'POST') return true;
  if (/\/news\/[^/]+$/.test(path) && verb === 'PATCH') return true;
  if (/\/tickets$/.test(path) && verb === 'POST') return true;
  if (/\/leaves$/.test(path) && verb === 'POST') return true;
  if (/\/tasks$/.test(path) && verb === 'POST') return true;
  if (/\/tasks\/[^/]+\/attachments$/.test(path) && verb === 'POST') return true;
  if (/\/inter-dept-requests$/.test(path) && verb === 'POST') return true;
  if (/\/inter-dept-requests\/[^/]+\/deliver$/.test(path) && verb === 'PATCH') {
    return true;
  }
  if (
    /\/procurement\/[^/]+\/quotations(\/batch)?$/.test(path) &&
    verb === 'POST'
  ) {
    return true;
  }
  if (/\/staff-requests\/[^/]+\/documents$/.test(path) && verb === 'POST') {
    return true;
  }
  if (/\/onboarding\/public\/[^/]+\/documents$/.test(path) && verb === 'POST') {
    return true;
  }
  if (
    /\/library\/books(\/[^/]+)?$/.test(path) &&
    (verb === 'POST' || verb === 'PATCH')
  ) {
    return true;
  }

  return false;
}

function readActorId(source: unknown): string | undefined {
  if (!source || typeof source !== 'object') return undefined;
  const record = source as Record<string, unknown>;
  for (const field of ACTOR_FIELDS) {
    const value = record[field];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return undefined;
}

@Injectable()
export class WriteThrottlerGuard extends ThrottlerGuard {
  protected async shouldSkip(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true;
    const { req } = this.getRequestResponse(context);
    const method =
      typeof req.method === 'string' ? req.method.toUpperCase() : '';
    if (READ_METHODS.has(method)) return true;
    return super.shouldSkip(context);
  }

  protected async getTracker(req: Record<string, unknown>): Promise<string> {
    const actorObj = req.actor as { id?: unknown } | undefined;
    if (typeof actorObj?.id === 'string' && actorObj.id.trim()) {
      return `user:${actorObj.id.trim()}`;
    }
    const headers = req.headers as
      Record<string, string | string[] | undefined> | undefined;
    const headerVal = headers?.['x-actor-user-id'];
    const headerActorId = Array.isArray(headerVal)
      ? headerVal[0]?.trim()
      : typeof headerVal === 'string'
        ? headerVal.trim()
        : undefined;
    if (headerActorId) return `user:${headerActorId}`;
    const actorId = readActorId(req.body) ?? readActorId(req.query);
    if (actorId) return `user:${actorId}`;
    const ip = typeof req.ip === 'string' && req.ip ? req.ip : 'unknown';
    return `ip:${ip}`;
  }

  /**
   * One bucket per person for every write, instead of a separate bucket per route.
   * The throttler name keeps chat / upload limits separate from the write limit.
   */
  protected generateKey(
    _context: ExecutionContext,
    suffix: string,
    name: string,
  ): string {
    return createHash('sha256').update(`${name}:${suffix}`).digest('hex');
  }

  protected async throwThrottlingException(): Promise<void> {
    throw new HttpException(
      {
        statusCode: HttpStatus.TOO_MANY_REQUESTS,
        message: RATE_LIMIT_MESSAGE,
        error: 'Too Many Requests',
      },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}
