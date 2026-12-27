import {
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { WorkspaceOAuthService } from './workspace-oauth.service';

const UPSTREAM_TIMEOUT_MS = 12_000;
const MAX_RETRY_ATTEMPTS = 2;

function mapUpstreamStatus(status: number): number {
  if (status === 400) return HttpStatus.BAD_REQUEST;
  if (status === 401) return HttpStatus.UNAUTHORIZED;
  if (status === 403) return HttpStatus.FORBIDDEN;
  if (status === 404 || status === 410) return HttpStatus.NOT_FOUND;
  if (status === 429) return HttpStatus.TOO_MANY_REQUESTS;
  if (status >= 500) return HttpStatus.BAD_GATEWAY;
  return HttpStatus.BAD_GATEWAY;
}

export class GoogleApiError extends HttpException {
  constructor(
    message: string,
    public readonly upstreamStatus: number,
    public readonly reason: string | null = null,
  ) {
    super(
      {
        statusCode: mapUpstreamStatus(upstreamStatus),
        message,
        googleStatus: upstreamStatus,
        reason,
      },
      mapUpstreamStatus(upstreamStatus),
    );
    this.name = 'GoogleApiError';
  }

  get isPermissionError(): boolean {
    return this.upstreamStatus === 403;
  }

  get isNotFound(): boolean {
    return this.upstreamStatus === 404;
  }

  get isRateLimited(): boolean {
    return this.upstreamStatus === 429;
  }

  get isAuthError(): boolean {
    return this.upstreamStatus === 401;
  }
}

type GoogleErrorEnvelope = {
  error?: {
    code?: number;
    message?: string;
    status?: string;
    errors?: Array<{ reason?: string; message?: string }>;
  };
};

@Injectable()
export class WorkspaceGoogleClientService {
  private readonly logger = new Logger(WorkspaceGoogleClientService.name);

  constructor(private readonly oauth: WorkspaceOAuthService) {}

  async request<T>(
    userId: string,
    url: string,
    options?: {
      method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
      body?: unknown;
      expectEmpty?: boolean;
    },
  ): Promise<T> {
    const method = options?.method ?? 'GET';
    let { accessToken } = await this.oauth.getValidAccessToken(userId, false);
    let retriedAuth = false;
    let transientRetries = 0;

    while (true) {
      const headers: Record<string, string> = {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
      };
      let serializedBody: string | undefined;
      if (options?.body !== undefined) {
        headers['Content-Type'] = 'application/json';
        serializedBody = JSON.stringify(options.body);
      }

      let response: Response;
      try {
        response = await fetch(url, {
          method,
          headers,
          body: serializedBody,
          signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
        });
      } catch (err) {
        if (transientRetries < MAX_RETRY_ATTEMPTS) {
          const delayMs = 350 * Math.pow(2, transientRetries);
          transientRetries += 1;
          await new Promise((resolve) => setTimeout(resolve, delayMs));
          continue;
        }
        this.logger.warn(
          `Google API network/timeout on ${method} ${url.split('?')[0]}: ${err instanceof Error ? err.message : String(err)}`,
        );
        throw new ServiceUnavailableException(
          'Google Workspace API is temporarily unreachable. Please try again shortly.',
        );
      }

      if (response.status === 401 && !retriedAuth) {
        retriedAuth = true;
        const refreshed = await this.oauth.getValidAccessToken(userId, true);
        accessToken = refreshed.accessToken;
        continue;
      }

      if (
        (response.status === 429 || response.status === 503) &&
        transientRetries < MAX_RETRY_ATTEMPTS
      ) {
        const delayMs = 350 * Math.pow(2, transientRetries);
        transientRetries += 1;
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        continue;
      }

      if (!response.ok) {
        const errPayload = (await response
          .json()
          .catch(() => ({}))) as GoogleErrorEnvelope;
        const reason =
          errPayload.error?.errors?.[0]?.reason ??
          errPayload.error?.status ??
          null;
        const message =
          errPayload.error?.message ??
          `Google API error (HTTP ${response.status})`;
        if (response.status >= 500) {
          this.logger.warn(
            `Google API ${method} ${url.split('?')[0]} failed (${response.status}): ${message}`,
          );
        }
        throw new GoogleApiError(message, response.status, reason);
      }

      if (options?.expectEmpty || response.status === 204) {
        return undefined as T;
      }

      return (await response.json()) as T;
    }
  }
}
