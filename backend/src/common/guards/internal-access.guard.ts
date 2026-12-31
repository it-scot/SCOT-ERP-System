import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { EmploymentStatus, Role } from '@prisma/client';
import { timingSafeEqual } from 'crypto';
import type { Request } from 'express';
import { getEnv } from '../../config/env';
import { PrismaService } from '../../prisma/prisma.service';

export const IS_PUBLIC_ROUTE_KEY = 'isPublicRoute';
export const PublicRoute = () => SetMetadata(IS_PUBLIC_ROUTE_KEY, true);

export type VerifiedActor = {
  id: string;
  role: Role;
  status: EmploymentStatus;
};

export type RequestWithActor = Request & {
  actor?: VerifiedActor;
};

const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const PRIVILEGED_ROLES = new Set<string>([
  Role.HR,
  Role.DI,
  Role.ADMIN_LOGISTICS,
  Role.HOD,
  Role.DEPUTY_HOD,
  Role.COO,
  Role.CEO,
  Role.CFO,
  Role.CAO,
]);
const INACTIVE_STATUSES = new Set<EmploymentStatus>([
  EmploymentStatus.RESIGNED,
  EmploymentStatus.TERMINATED,
  EmploymentStatus.DISMISSED,
]);
const ACTOR_CACHE_TTL_MS = 30_000;
const ACTOR_CACHE_MAX_ENTRIES = 500;
const actorCacheByPrisma = new WeakMap<
  object,
  Map<string, { actor: VerifiedActor; expiresAt: number }>
>();

function getActorCache(prisma: object) {
  let cache = actorCacheByPrisma.get(prisma);
  if (!cache) {
    cache = new Map();
    actorCacheByPrisma.set(prisma, cache);
  }
  return cache;
}

/** Evict a user from the short-lived actor guard cache when role/status changes. */
export function invalidateActorGuardCache(prisma: object, userId: string) {
  actorCacheByPrisma.get(prisma)?.delete(userId);
}

export function verifySharedSecretHeader(provided: string | undefined): void {
  let expected: string | null = null;
  try {
    expected = getEnv().internalApiSecret;
  } catch {
    expected = process.env.INTERNAL_API_SECRET?.trim() || null;
  }
  if (!expected) return;

  const actual = (provided ?? '').trim();
  const a = Buffer.from(actual);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    throw new UnauthorizedException('Invalid or missing API secret');
  }
}

function readHeader(req: Request, name: string): string {
  const value = req.headers[name.toLowerCase()];
  if (Array.isArray(value)) return (value[0] ?? '').trim();
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * Interim access guard until Google OAuth + httpOnly sessions are implemented.
 * Verifies the optional INTERNAL_API_SECRET header and resolves x-actor-user-id
 * against the database so sensitive endpoints cannot be called anonymously or
 * with a forged privileged actorRole.
 */
@Injectable()
export class InternalAccessGuard implements CanActivate {
  constructor(
    protected readonly prisma: PrismaService,
    protected readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true;

    const isPublic = this.reflector.getAllAndOverride<boolean>(
      IS_PUBLIC_ROUTE_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (isPublic) return true;

    const req = context.switchToHttp().getRequest<RequestWithActor>();
    verifySharedSecretHeader(readHeader(req, 'x-api-secret'));

    const actorUserId = readHeader(req, 'x-actor-user-id');
    if (!actorUserId) {
      throw new UnauthorizedException('Missing actor identity header');
    }

    const cache = getActorCache(this.prisma);
    const now = Date.now();
    const cached = cache.get(actorUserId);
    let actor: VerifiedActor | null =
      cached && cached.expiresAt > now ? cached.actor : null;

    if (!actor) {
      actor = await this.prisma.user.findUnique({
        where: { id: actorUserId },
        select: { id: true, role: true, status: true },
      });
      if (actor && !INACTIVE_STATUSES.has(actor.status)) {
        if (cache.size >= ACTOR_CACHE_MAX_ENTRIES) {
          cache.clear();
        }
        cache.set(actorUserId, { actor, expiresAt: now + ACTOR_CACHE_TTL_MS });
      }
    }
    if (!actor || INACTIVE_STATUSES.has(actor.status)) {
      cache.delete(actorUserId);
      throw new UnauthorizedException('Invalid or inactive actor');
    }

    // Prevent impersonating another actor via body or query actorUserId (validate BOTH independently
    // so an empty/benign body field cannot shadow a spoofed query param on DELETE/PATCH).
    const body = req.body as Record<string, unknown> | undefined;
    const bodyActorId =
      typeof body?.actorUserId === 'string' ? body.actorUserId.trim() : '';
    const queryActorId =
      typeof req.query?.actorUserId === 'string'
        ? req.query.actorUserId.trim()
        : '';

    if (
      (bodyActorId && bodyActorId !== actor.id) ||
      (queryActorId && queryActorId !== actor.id)
    ) {
      throw new ForbiddenException('Actor ID does not match verified account');
    }

    // Prevent escalating a lower-privileged actor by spoofing actorRole in body OR query.
    const bodyRole =
      typeof body?.actorRole === 'string' ? body.actorRole.trim() : '';
    const queryRole =
      typeof req.query?.actorRole === 'string' ? req.query.actorRole.trim() : '';

    if (
      (bodyRole && PRIVILEGED_ROLES.has(bodyRole) && bodyRole !== actor.role) ||
      (queryRole &&
        PRIVILEGED_ROLES.has(queryRole) &&
        queryRole !== actor.role)
    ) {
      throw new ForbiddenException(
        'Actor role does not match verified account',
      );
    }

    req.actor = actor;
    return true;
  }
}

/**
 * Applies InternalAccessGuard to write methods (POST, PATCH, PUT, DELETE) while
 * leaving read methods (GET, HEAD, OPTIONS) untouched.
 */
@Injectable()
export class InternalWriteGuard extends InternalAccessGuard {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true;
    const req = context.switchToHttp().getRequest<Request>();
    if (READ_METHODS.has((req.method ?? '').toUpperCase())) {
      return true;
    }
    return super.canActivate(context);
  }
}
