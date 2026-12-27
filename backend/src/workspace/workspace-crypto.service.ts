import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';
import { getEnv } from '../config/env';

const CIPHER_PREFIX = 'v1';
const IV_BYTES = 12;
const AUTH_TAG_BYTES = 16;

export type OAuthStatePayload = {
  userId: string;
  nonce: string;
  returnPath: string;
  exp: number;
};

@Injectable()
export class WorkspaceCryptoService {
  private readonly logger = new Logger(WorkspaceCryptoService.name);
  private warnedFallbackKey = false;

  hasValidProductionKey(): boolean {
    const raw = getEnv().workspaceTokenEncryptionKey;
    if (!raw) return false;
    if (/^[0-9a-fA-F]{64}$/.test(raw)) return true;
    if (/^[A-Za-z0-9+/]+=*$/.test(raw)) {
      return Buffer.from(raw, 'base64').length === 32;
    }
    return false;
  }

  /** Resolve a 32-byte AES-256 key from WORKSPACE_TOKEN_ENCRYPTION_KEY (or dev fallback). */
  private resolveMasterKey(): Buffer {
    const env = getEnv();
    const raw = env.workspaceTokenEncryptionKey;
    if (raw) {
      if (/^[0-9a-fA-F]{64}$/.test(raw)) {
        return Buffer.from(raw, 'hex');
      }
      if (/^[A-Za-z0-9+/]+=*$/.test(raw)) {
        const b64 = Buffer.from(raw, 'base64');
        if (b64.length === 32) {
          return b64;
        }
      }
      throw new ServiceUnavailableException(
        'WORKSPACE_TOKEN_ENCRYPTION_KEY must be a 64-char hex string or 32-byte base64 key.',
      );
    }

    if (env.nodeEnv === 'production') {
      throw new ServiceUnavailableException(
        'WORKSPACE_TOKEN_ENCRYPTION_KEY is required in production to store Google tokens securely.',
      );
    }

    if (!this.warnedFallbackKey) {
      this.warnedFallbackKey = true;
      this.logger.warn(
        'WORKSPACE_TOKEN_ENCRYPTION_KEY is not set; using a development-only derived key. Set a 32-byte key before production.',
      );
    }
    return createHash('sha256')
      .update(
        `scot-erp-dev-workspace-key:${env.googleClientSecret ?? 'local-dev'}`,
      )
      .digest();
  }

  /** Derive a separate HMAC signing key for OAuth state tokens. */
  private resolveStateSigningKey(): Buffer {
    return createHash('sha256')
      .update(this.resolveMasterKey())
      .update(':oauth-state-hmac')
      .digest();
  }

  encrypt(plaintext: string): string {
    const key = this.resolveMasterKey();
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv('aes-256-gcm', key, iv, {
      authTagLength: AUTH_TAG_BYTES,
    });
    const encrypted = Buffer.concat([
      cipher.update(plaintext, 'utf8'),
      cipher.final(),
    ]);
    const authTag = cipher.getAuthTag();
    return [
      CIPHER_PREFIX,
      iv.toString('base64'),
      authTag.toString('base64'),
      encrypted.toString('base64'),
    ].join(':');
  }

  decrypt(packed: string): string {
    const parts = packed.split(':');
    if (parts.length !== 4 || parts[0] !== CIPHER_PREFIX) {
      throw new Error('Malformed encrypted token payload');
    }
    const key = this.resolveMasterKey();
    const iv = Buffer.from(parts[1], 'base64');
    const authTag = Buffer.from(parts[2], 'base64');
    const ciphertext = Buffer.from(parts[3], 'base64');
    if (iv.length !== IV_BYTES || authTag.length !== AUTH_TAG_BYTES) {
      throw new Error('Invalid AES-GCM IV or authentication tag length');
    }
    const decipher = createDecipheriv('aes-256-gcm', key, iv, {
      authTagLength: AUTH_TAG_BYTES,
    });
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  }

  generateNonce(): string {
    return randomBytes(24).toString('base64url');
  }

  generatePkcePair(): { verifier: string; challenge: string } {
    const verifier = randomBytes(32).toString('base64url');
    const challenge = createHash('sha256').update(verifier).digest('base64url');
    return { verifier, challenge };
  }

  signOAuthState(payload: OAuthStatePayload): string {
    const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString(
      'base64url',
    );
    const sig = createHmac('sha256', this.resolveStateSigningKey())
      .update(encoded)
      .digest('base64url');
    return `${encoded}.${sig}`;
  }

  verifyOAuthState(token: string): OAuthStatePayload | null {
    const dotIndex = token.indexOf('.');
    if (dotIndex <= 0 || dotIndex !== token.lastIndexOf('.')) {
      return null;
    }
    const encoded = token.slice(0, dotIndex);
    const receivedSig = token.slice(dotIndex + 1);
    if (!encoded || !receivedSig) return null;

    const expectedSig = createHmac('sha256', this.resolveStateSigningKey())
      .update(encoded)
      .digest('base64url');

    const a = Buffer.from(receivedSig, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      return null;
    }

    try {
      const parsed = JSON.parse(
        Buffer.from(encoded, 'base64url').toString('utf8'),
      ) as Partial<OAuthStatePayload>;
      if (
        typeof parsed.userId !== 'string' ||
        typeof parsed.nonce !== 'string' ||
        typeof parsed.returnPath !== 'string' ||
        typeof parsed.exp !== 'number'
      ) {
        return null;
      }
      if (Date.now() > parsed.exp) {
        return null;
      }
      return {
        userId: parsed.userId,
        nonce: parsed.nonce,
        returnPath: parsed.returnPath,
        exp: parsed.exp,
      };
    } catch {
      return null;
    }
  }

  hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  hashStateToken(token: string): string {
    return this.hashToken(token);
  }

  timingSafeHexEqual(a: string, b: string): boolean {
    const ba = Buffer.from(a, 'utf8');
    const bb = Buffer.from(b, 'utf8');
    return ba.length === bb.length && timingSafeEqual(ba, bb);
  }
}
