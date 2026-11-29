import { createHash } from 'crypto';
import {
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';

const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const ACTOR_FIELDS = ['actorUserId', 'userId', 'senderId', 'createdById'] as const;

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
    const method = typeof req.method === 'string' ? req.method.toUpperCase() : '';
    if (READ_METHODS.has(method)) return true;
    return super.shouldSkip(context);
  }

  protected async getTracker(req: Record<string, unknown>): Promise<string> {
    const actorId = readActorId(req.body) ?? readActorId(req.query);
    if (actorId) return `user:${actorId}`;
    const ip = typeof req.ip === 'string' && req.ip ? req.ip : 'unknown';
    return `ip:${ip}`;
  }

  /**
   * One bucket per person for every write, instead of a separate bucket per route.
   * The throttler name keeps the chat limit (1/s) separate from the write limit (5/10s).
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
