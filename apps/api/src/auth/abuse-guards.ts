import {
  type CanActivate,
  type ExecutionContext,
  HttpStatus,
  Inject,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { ErrorCode } from '@leadpilot/shared';
import type { Request, Response } from 'express';
import { PinoLogger } from 'nestjs-pino';
import { DomainError } from '../common/errors/domain-error';
import type { Env } from '../config/env.schema';
import { FixedWindowLimiter, type WindowStore } from '../ingest/rate-limiter';
import { PrismaService } from '../prisma/prisma.service';
import { WINDOW_STORE } from '../redis/redis.tokens';
import { getAuthContext } from './auth-context';

const SKIP_API_LIMIT = 'abuse:skipApiLimit';
const ROUTE_LIMIT = 'abuse:routeLimit';
const NOT_FOR_DEMO = 'abuse:notForDemo';

/** The route has its own, better-fitting limits (ingest: per source key; health: probes). */
export const SkipApiRateLimit = () => SetMetadata(SKIP_API_LIMIT, true);

/**
 * A heavy route (a whole export, re-rating every lead) gets its own small allowance per
 * workspace per minute, on top of the general one.
 */
export const RouteLimit = (name: string, perMinute: number) =>
  SetMetadata(ROUTE_LIMIT, { name, perMinute });

/** Refused for the shared public demo account (see DEMO_ACCOUNT_EMAIL). */
export const NotForDemo = () => SetMetadata(NOT_FOR_DEMO, true);

function tooMany(response: Response, retryAfter: number): DomainError {
  response.setHeader('Retry-After', String(retryAfter));
  return new DomainError(ErrorCode.RATE_LIMITED, 'Too many requests', HttpStatus.TOO_MANY_REQUESTS);
}

/**
 * The general API limit: every request counts, per person and address when signed in (so the
 * demo account, shared by many visitors, is still counted per visitor), per address otherwise.
 * Runs after JwtAuthGuard, so it knows who is calling. Counters live in Redis (shared by every
 * API process). If Redis cannot answer, the request goes through: a broken counter must not take
 * the whole API down with it (the database and the AI keep their own limits).
 */
@Injectable()
export class ApiRateLimitGuard implements CanActivate {
  private readonly general: FixedWindowLimiter;
  private readonly routes = new Map<string, FixedWindowLimiter>();

  constructor(
    private readonly reflector: Reflector,
    @Inject(WINDOW_STORE) private readonly store: WindowStore,
    config: ConfigService<Env, true>,
    private readonly logger: PinoLogger,
  ) {
    this.general = new FixedWindowLimiter(
      config.get('API_RATE_LIMIT_PER_MINUTE', { infer: true }),
      store,
      'api:min',
    );
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.general.limit === 0) return true; // limits off (tests, or behind another limiter)
    if (this.reflector.getAllAndOverride<boolean>(SKIP_API_LIMIT, targets)) return true;
    const http = context.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();
    const auth = getAuthContext(request);
    const ip = request.ip ?? 'unknown';

    try {
      const wait = await this.general.hit(auth ? `u:${auth.userId}:${ip}` : `ip:${ip}`);
      if (wait > 0) throw tooMany(response, wait);
      const route = this.reflector.getAllAndOverride<{ name: string; perMinute: number }>(
        ROUTE_LIMIT,
        targets,
      );
      if (route && auth) {
        const wait = await this.limiter(route.name, route.perMinute).hit(auth.workspaceId);
        if (wait > 0) throw tooMany(response, wait);
      }
    } catch (error) {
      if (error instanceof DomainError) throw error;
      this.logger.warn({ err: error }, 'rate limit store unavailable, request allowed');
    }
    return true;
  }

  private limiter(name: string, perMinute: number): FixedWindowLimiter {
    let limiter = this.routes.get(name);
    if (!limiter) {
      limiter = new FixedWindowLimiter(perMinute, this.store, `api:route:${name}`);
      this.routes.set(name, limiter);
    }
    return limiter;
  }
}

/**
 * Keeps the shared public demo usable: signed in as DEMO_ACCOUNT_EMAIL, routes marked
 * @NotForDemo() answer 403 (change the password, delete the workspace, change the team...).
 * Everything else, rating and reviewing leads included, works, so visitors can try the product.
 * Looks the person up only on those few routes, and only when a demo account is configured.
 */
@Injectable()
export class DemoGuard implements CanActivate {
  private readonly demoEmail: string | undefined;

  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
    config: ConfigService<Env, true>,
  ) {
    this.demoEmail = config.get('DEMO_ACCOUNT_EMAIL', { infer: true })?.toLowerCase();
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (!this.demoEmail) return true;
    const marked = this.reflector.getAllAndOverride<boolean>(NOT_FOR_DEMO, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!marked) return true;
    const auth = getAuthContext(context.switchToHttp().getRequest<Request>());
    if (!auth) return true;
    const user = await this.prisma.user.findUnique({
      where: { id: auth.userId },
      select: { email: true },
    });
    if (user?.email.toLowerCase() === this.demoEmail) {
      throw new DomainError(
        ErrorCode.FORBIDDEN,
        'The public demo cannot change this',
        HttpStatus.FORBIDDEN,
      );
    }
    return true;
  }
}
