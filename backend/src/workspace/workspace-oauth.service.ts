import {
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { GoogleConnectionStatus } from '@prisma/client';
import { getEnv } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import { WorkspaceCryptoService } from './workspace-crypto.service';
import {
  GOOGLE_WORKSPACE_SCOPES,
  type WorkspaceConnectionStatusResponse,
} from './workspace.types';

const GOOGLE_AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const GOOGLE_USERINFO_ENDPOINT =
  'https://openidconnect.googleapis.com/v1/userinfo';
const GOOGLE_REVOKE_ENDPOINT = 'https://oauth2.googleapis.com/revoke';

export const OAUTH_BROWSER_COOKIE_NAME = 'scot_ws_oauth';
export const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
const TOKEN_REFRESH_SKEW_MS = 90 * 1000;
const UPSTREAM_TIMEOUT_MS = 12_000;
const SAFE_RETURN_PATH_RE = /^\/workspace(?:\/[a-z0-9-]+)*$/i;

type GoogleTokenResponse = {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
  token_type?: string;
  error?: string;
  error_description?: string;
};

type GoogleUserInfoResponse = {
  sub?: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
  hd?: string;
};

@Injectable()
export class WorkspaceOAuthService {
  private readonly logger = new Logger(WorkspaceOAuthService.name);
  /** Serializes concurrent refresh attempts for the same userId. */
  private readonly inflightRefresh = new Map<string, Promise<string>>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: WorkspaceCryptoService,
  ) {}

  isConfigured(): boolean {
    const env = getEnv();
    if (!env.googleClientId || !env.googleClientSecret) return false;
    if (env.nodeEnv === 'production' && !this.crypto.hasValidProductionKey()) {
      return false;
    }
    return true;
  }

  private sanitizeReturnPath(raw?: string): string {
    if (!raw || typeof raw !== 'string') return '/workspace';
    const trimmed = raw.trim();
    if (!SAFE_RETURN_PATH_RE.test(trimmed)) {
      return '/workspace';
    }
    return trimmed.slice(0, 120);
  }

  async getConnectionStatus(
    userId: string,
  ): Promise<WorkspaceConnectionStatusResponse> {
    const env = getEnv();
    const configured = this.isConfigured();
    const connection = await this.prisma.googleAccountConnection.findUnique({
      where: { userId },
      select: {
        status: true,
        googleEmail: true,
        googleName: true,
        avatarUrl: true,
        grantedScopes: true,
        lastSyncedAt: true,
        lastError: true,
      },
    });

    if (!connection) {
      return {
        configured,
        allowedDomain: env.googleAllowedDomain,
        redirectUri: env.googleOAuthRedirectUri,
        connected: false,
        status: 'DISCONNECTED',
        googleEmail: null,
        googleName: null,
        avatarUrl: null,
        grantedScopes: [],
        lastSyncedAt: null,
        lastError: null,
      };
    }

    return {
      configured,
      allowedDomain: env.googleAllowedDomain,
      redirectUri: env.googleOAuthRedirectUri,
      connected: connection.status === GoogleConnectionStatus.CONNECTED,
      status: connection.status,
      googleEmail: connection.googleEmail,
      googleName: connection.googleName,
      avatarUrl: connection.avatarUrl,
      grantedScopes: connection.grantedScopes,
      lastSyncedAt: connection.lastSyncedAt?.toISOString() ?? null,
      lastError: connection.lastError,
    };
  }

  async createConnectUrl(
    userId: string,
    returnPath?: string,
  ): Promise<{ authUrl: string; browserCookieToken: string }> {
    const env = getEnv();
    if (!this.isConfigured() || !env.googleClientId || !env.googleClientSecret) {
      throw new ServiceUnavailableException(
        'Google Workspace OAuth is not configured on this server. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in backend/.env.',
      );
    }

    const safeReturnPath = this.sanitizeReturnPath(returnPath);
    const exp = Date.now() + OAUTH_STATE_TTL_MS;
    const state = this.crypto.signOAuthState({
      userId,
      nonce: this.crypto.generateNonce(),
      returnPath: safeReturnPath,
      exp,
    });
    const stateHash = this.crypto.hashStateToken(state);
    const browserCookieToken = this.crypto.generateNonce();
    const browserTokenHash = this.crypto.hashToken(browserCookieToken);
    const pkce = this.crypto.generatePkcePair();
    const encryptedVerifier = this.crypto.encrypt(pkce.verifier);

    await this.prisma.$transaction([
      this.prisma.workspaceOAuthState.deleteMany({
        where: {
          userId,
          expiresAt: { lt: new Date() },
        },
      }),
      this.prisma.workspaceOAuthState.create({
        data: {
          userId,
          stateHash,
          browserTokenHash,
          codeVerifier: encryptedVerifier,
          returnPath: safeReturnPath,
          expiresAt: new Date(exp),
        },
      }),
    ]);

    const params = new URLSearchParams({
      client_id: env.googleClientId,
      redirect_uri: env.googleOAuthRedirectUri,
      response_type: 'code',
      scope: GOOGLE_WORKSPACE_SCOPES.join(' '),
      access_type: 'offline',
      prompt: 'consent',
      include_granted_scopes: 'true',
      code_challenge: pkce.challenge,
      code_challenge_method: 'S256',
      state,
    });

    if (env.googleAllowedDomain) {
      params.set('hd', env.googleAllowedDomain);
    }

    return {
      authUrl: `${GOOGLE_AUTH_ENDPOINT}?${params.toString()}`,
      browserCookieToken,
    };
  }

  async handleCallback(params: {
    code?: string;
    state?: string;
    error?: string;
    browserCookieToken?: string;
  }): Promise<{
    userId: string | null;
    connected: boolean;
    redirectUrl: string;
  }> {
    const env = getEnv();
    const fallbackUrl = `${env.frontendUrl}/workspace`;

    if (!params.state) {
      return {
        userId: null,
        connected: false,
        redirectUrl: `${fallbackUrl}?error=invalid_state`,
      };
    }

    const verified = this.crypto.verifyOAuthState(params.state);
    if (!verified) {
      return {
        userId: null,
        connected: false,
        redirectUrl: `${fallbackUrl}?error=expired_state`,
      };
    }

    const stateHash = this.crypto.hashStateToken(params.state);
    const stateRow = await this.prisma.workspaceOAuthState.findUnique({
      where: { stateHash },
    });
    if (
      !stateRow ||
      stateRow.userId !== verified.userId ||
      stateRow.consumedAt !== null ||
      stateRow.expiresAt.getTime() < Date.now()
    ) {
      return {
        userId: null,
        connected: false,
        redirectUrl: `${fallbackUrl}?error=invalid_state`,
      };
    }

    // Bind callback to the browser that initiated /connect (blocks cross-user link CSRF).
    if (stateRow.browserTokenHash) {
      const provided = params.browserCookieToken?.trim() ?? '';
      if (!provided) {
        return {
          userId: null,
          connected: false,
          redirectUrl: `${fallbackUrl}?error=browser_mismatch`,
        };
      }
      const providedHash = this.crypto.hashToken(provided);
      if (
        !this.crypto.timingSafeHexEqual(providedHash, stateRow.browserTokenHash)
      ) {
        return {
          userId: null,
          connected: false,
          redirectUrl: `${fallbackUrl}?error=browser_mismatch`,
        };
      }
    }

    // Atomically mark state consumed so replay attempts fail.
    const claimed = await this.prisma.workspaceOAuthState.updateMany({
      where: { id: stateRow.id, consumedAt: null },
      data: { consumedAt: new Date() },
    });
    if (claimed.count !== 1) {
      return {
        userId: null,
        connected: false,
        redirectUrl: `${fallbackUrl}?error=replayed_state`,
      };
    }

    const safeReturnUrl = `${env.frontendUrl}${this.sanitizeReturnPath(stateRow.returnPath)}`;

    if (params.error) {
      return {
        userId: verified.userId,
        connected: false,
        redirectUrl: `${safeReturnUrl}?error=${encodeURIComponent(params.error)}`,
      };
    }

    if (!params.code || !env.googleClientId || !env.googleClientSecret) {
      return {
        userId: verified.userId,
        connected: false,
        redirectUrl: `${safeReturnUrl}?error=missing_code`,
      };
    }

    try {
      const codeVerifier = stateRow.codeVerifier
        ? this.crypto.decrypt(stateRow.codeVerifier)
        : undefined;
      const tokenData = await this.exchangeAuthorizationCode(
        params.code,
        codeVerifier,
      );
      if (!tokenData.access_token) {
        return {
          userId: verified.userId,
          connected: false,
          redirectUrl: `${safeReturnUrl}?error=token_exchange_failed`,
        };
      }

      const userInfo = await this.fetchUserInfo(tokenData.access_token);
      if (!userInfo.sub || !userInfo.email) {
        return {
          userId: verified.userId,
          connected: false,
          redirectUrl: `${safeReturnUrl}?error=userinfo_failed`,
        };
      }

      const normalizedEmail = userInfo.email.trim().toLowerCase();
      if (env.googleAllowedDomain) {
        const expectedSuffix = `@${env.googleAllowedDomain}`;
        if (
          !normalizedEmail.endsWith(expectedSuffix) ||
          userInfo.email_verified !== true
        ) {
          await this.revokeTokenBestEffort(
            tokenData.refresh_token ?? tokenData.access_token,
          );
          return {
            userId: verified.userId,
            connected: false,
            redirectUrl: `${safeReturnUrl}?error=domain_not_allowed&allowedDomain=${encodeURIComponent(env.googleAllowedDomain)}`,
          };
        }
      }

      const existing = await this.prisma.googleAccountConnection.findUnique({
        where: { userId: verified.userId },
        select: { encryptedRefreshToken: true, googleSub: true },
      });

      const switchedGoogleAccount =
        Boolean(existing) && existing!.googleSub !== userInfo.sub;

      const encryptedAccessToken = this.crypto.encrypt(tokenData.access_token);
      const encryptedRefreshToken = tokenData.refresh_token
        ? this.crypto.encrypt(tokenData.refresh_token)
        : existing && !switchedGoogleAccount
          ? existing.encryptedRefreshToken
          : null;

      const expiresInSec =
        typeof tokenData.expires_in === 'number' && tokenData.expires_in > 0
          ? tokenData.expires_in
          : 3600;
      const tokenExpiresAt = new Date(Date.now() + expiresInSec * 1000);
      const grantedScopes = (tokenData.scope ?? '')
        .split(/\s+/)
        .map((s) => s.trim())
        .filter(Boolean);

      await this.prisma.$transaction(async (tx) => {
        if (switchedGoogleAccount) {
          await tx.workspaceMeeting.deleteMany({
            where: { userId: verified.userId },
          });
          await tx.workspaceCalendarEvent.deleteMany({
            where: { userId: verified.userId },
          });
        }

        await tx.googleAccountConnection.upsert({
          where: { userId: verified.userId },
          create: {
            userId: verified.userId,
            googleSub: userInfo.sub!,
            googleEmail: normalizedEmail,
            googleName: userInfo.name ?? null,
            avatarUrl: userInfo.picture ?? null,
            encryptedAccessToken,
            encryptedRefreshToken,
            tokenExpiresAt,
            grantedScopes,
            status: GoogleConnectionStatus.CONNECTED,
            lastError: null,
          },
          update: {
            googleSub: userInfo.sub!,
            googleEmail: normalizedEmail,
            googleName: userInfo.name ?? null,
            avatarUrl: userInfo.picture ?? null,
            encryptedAccessToken,
            encryptedRefreshToken,
            tokenExpiresAt,
            grantedScopes,
            status: GoogleConnectionStatus.CONNECTED,
            lastError: null,
            ...(switchedGoogleAccount
              ? { lastSyncedAt: null, calendarSyncToken: null }
              : {}),
          },
        });
      });

      return {
        userId: verified.userId,
        connected: true,
        redirectUrl: `${safeReturnUrl}?connected=1`,
      };
    } catch (err) {
      this.logger.warn(
        `Google OAuth callback failed for user ${verified.userId}: ${err instanceof Error ? err.message : String(err)}`,
      );
      return {
        userId: verified.userId,
        connected: false,
        redirectUrl: `${safeReturnUrl}?error=oauth_failed`,
      };
    }
  }

  async getValidAccessToken(
    userId: string,
    forceRefresh = false,
  ): Promise<{ accessToken: string; googleEmail: string; grantedScopes: string[] }> {
    const connection = await this.prisma.googleAccountConnection.findUnique({
      where: { userId },
    });
    if (!connection) {
      throw new UnauthorizedException({
        code: 'GOOGLE_NOT_CONNECTED',
        message: 'Connect your Google account in My Workspace to continue.',
      });
    }
    if (connection.status === GoogleConnectionStatus.REVOKED) {
      throw new UnauthorizedException({
        code: 'GOOGLE_TOKEN_REVOKED',
        message:
          'Your Google account connection was revoked or expired. Please reconnect in My Workspace.',
      });
    }

    const stillFresh =
      !forceRefresh &&
      connection.status === GoogleConnectionStatus.CONNECTED &&
      connection.tokenExpiresAt.getTime() > Date.now() + TOKEN_REFRESH_SKEW_MS;

    if (stillFresh) {
      try {
        return {
          accessToken: this.crypto.decrypt(connection.encryptedAccessToken),
          googleEmail: connection.googleEmail,
          grantedScopes: connection.grantedScopes,
        };
      } catch {
        // Fall through to refresh if decryption fails after key rotation.
      }
    }

    const accessToken = await this.refreshAccessTokenLocked(userId);
    return {
      accessToken,
      googleEmail: connection.googleEmail,
      grantedScopes: connection.grantedScopes,
    };
  }

  private async refreshAccessTokenLocked(userId: string): Promise<string> {
    const pending = this.inflightRefresh.get(userId);
    if (pending) return pending;

    const promise = this.performTokenRefresh(userId).finally(() => {
      this.inflightRefresh.delete(userId);
    });
    this.inflightRefresh.set(userId, promise);
    return promise;
  }

  private async performTokenRefresh(userId: string): Promise<string> {
    const env = getEnv();
    if (!env.googleClientId || !env.googleClientSecret) {
      throw new ServiceUnavailableException(
        'Google Workspace OAuth is not configured on this server.',
      );
    }

    const connection = await this.prisma.googleAccountConnection.findUnique({
      where: { userId },
    });
    if (!connection || !connection.encryptedRefreshToken) {
      if (connection) {
        await this.prisma.googleAccountConnection.update({
          where: { userId },
          data: {
            status: GoogleConnectionStatus.EXPIRED,
            lastError: 'Missing refresh token. Reconnect your Google account.',
          },
        });
      }
      throw new UnauthorizedException({
        code: 'GOOGLE_TOKEN_EXPIRED',
        message:
          'Your Google session expired. Please reconnect your Google account.',
      });
    }

    let refreshToken: string;
    try {
      refreshToken = this.crypto.decrypt(connection.encryptedRefreshToken);
    } catch {
      await this.prisma.googleAccountConnection.update({
        where: { userId },
        data: {
          status: GoogleConnectionStatus.EXPIRED,
          lastError: 'Stored credentials could not be decrypted. Please reconnect.',
        },
      });
      throw new UnauthorizedException({
        code: 'GOOGLE_TOKEN_EXPIRED',
        message: 'Please reconnect your Google account.',
      });
    }

    const body = new URLSearchParams({
      client_id: env.googleClientId,
      client_secret: env.googleClientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    });

    let response: Response;
    try {
      response = await fetch(GOOGLE_TOKEN_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      });
    } catch {
      throw new ServiceUnavailableException(
        'Google authentication server is temporarily unreachable. Please try again shortly.',
      );
    }

    // Do NOT mark connection EXPIRED on transient 429/5xx upstream blips.
    if (response.status === 429 || response.status >= 500) {
      throw new ServiceUnavailableException(
        `Google authentication service temporarily unavailable (HTTP ${response.status}).`,
      );
    }

    const data = (await response.json().catch(() => ({}))) as GoogleTokenResponse;

    if (!response.ok || !data.access_token) {
      const revoked = data.error === 'invalid_grant';
      const permanentOAuthFailure =
        revoked ||
        data.error === 'unauthorized_client' ||
        response.status === 400 ||
        response.status === 401;
      if (permanentOAuthFailure) {
        await this.prisma.googleAccountConnection.update({
          where: { userId },
          data: {
            status: revoked
              ? GoogleConnectionStatus.REVOKED
              : GoogleConnectionStatus.EXPIRED,
            encryptedRefreshToken: revoked
              ? null
              : connection.encryptedRefreshToken,
            lastError:
              data.error_description ??
              data.error ??
              `Token refresh failed (HTTP ${response.status})`,
          },
        });
      }
      throw new UnauthorizedException({
        code: revoked ? 'GOOGLE_TOKEN_REVOKED' : 'GOOGLE_TOKEN_EXPIRED',
        message: revoked
          ? 'Google access was revoked. Please reconnect your Google account.'
          : 'Google session expired. Please reconnect your Google account.',
      });
    }

    const expiresInSec =
      typeof data.expires_in === 'number' && data.expires_in > 0
        ? data.expires_in
        : 3600;
    const encryptedAccessToken = this.crypto.encrypt(data.access_token);
    const encryptedRefreshToken = data.refresh_token
      ? this.crypto.encrypt(data.refresh_token)
      : connection.encryptedRefreshToken;
    const updatedScopes = data.scope
      ? data.scope
          .split(/\s+/)
          .map((s) => s.trim())
          .filter(Boolean)
      : connection.grantedScopes;

    await this.prisma.googleAccountConnection.update({
      where: { userId },
      data: {
        encryptedAccessToken,
        encryptedRefreshToken,
        tokenExpiresAt: new Date(Date.now() + expiresInSec * 1000),
        grantedScopes: updatedScopes,
        status: GoogleConnectionStatus.CONNECTED,
        lastError: null,
      },
    });

    return data.access_token;
  }

  async disconnect(userId: string): Promise<{ disconnected: true }> {
    const existing = await this.prisma.googleAccountConnection.findUnique({
      where: { userId },
      select: {
        encryptedAccessToken: true,
        encryptedRefreshToken: true,
      },
    });

    if (existing) {
      const tokenToRevoke =
        existing.encryptedRefreshToken ?? existing.encryptedAccessToken;
      try {
        const plain = this.crypto.decrypt(tokenToRevoke);
        await this.revokeTokenBestEffort(plain);
      } catch {
        // Ignore decrypt/revoke errors on disconnect.
      }
    }

    await this.prisma.$transaction([
      this.prisma.googleAccountConnection.deleteMany({ where: { userId } }),
      this.prisma.workspaceOAuthState.deleteMany({ where: { userId } }),
      this.prisma.workspaceMeeting.deleteMany({ where: { userId } }),
      this.prisma.workspaceCalendarEvent.deleteMany({ where: { userId } }),
    ]);

    return { disconnected: true };
  }

  private async exchangeAuthorizationCode(
    code: string,
    codeVerifier?: string,
  ): Promise<GoogleTokenResponse> {
    const env = getEnv();
    const params: Record<string, string> = {
      code,
      client_id: env.googleClientId ?? '',
      client_secret: env.googleClientSecret ?? '',
      redirect_uri: env.googleOAuthRedirectUri,
      grant_type: 'authorization_code',
    };
    if (codeVerifier) {
      params.code_verifier = codeVerifier;
    }

    const response = await fetch(GOOGLE_TOKEN_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(params).toString(),
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });

    const data = (await response.json().catch(() => ({}))) as GoogleTokenResponse;
    if (!response.ok) {
      throw new Error(
        data.error_description ?? data.error ?? `HTTP ${response.status}`,
      );
    }
    return data;
  }

  private async fetchUserInfo(
    accessToken: string,
  ): Promise<GoogleUserInfoResponse> {
    const response = await fetch(GOOGLE_USERINFO_ENDPOINT, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new Error(`Google userinfo failed (HTTP ${response.status})`);
    }
    return (await response.json()) as GoogleUserInfoResponse;
  }

  private async revokeTokenBestEffort(token: string): Promise<void> {
    try {
      await fetch(GOOGLE_REVOKE_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ token }).toString(),
        signal: AbortSignal.timeout(5_000),
      });
    } catch {
      // Best-effort revocation; local deletion still completes.
    }
  }
}
