import {
  hashPassword,
  verifyPassword,
  signAccessToken,
  verifyAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  blacklistRefreshToken,
  isRefreshTokenBlacklisted,
  hashRefreshToken,
  getTokenExpirationDate,
} from './auth.service';
import jwt from 'jsonwebtoken';

const payload = { userId: 'user-123', role: 'ADMIN' as const, organizationId: null, subscriptionStatus: null };

describe('hashPassword / verifyPassword', () => {
  it('hashes a password and verifies it correctly', async () => {
    const hash = await hashPassword('MySecret123!');
    expect(hash).not.toBe('MySecret123!');
    await expect(verifyPassword('MySecret123!', hash)).resolves.toBe(true);
  });

  it('rejects wrong password', async () => {
    const hash = await hashPassword('MySecret123!');
    await expect(verifyPassword('wrong', hash)).resolves.toBe(false);
  });
});

describe('signAccessToken / verifyAccessToken', () => {
  it('signs and verifies an access token', () => {
    const token = signAccessToken(payload);
    expect(typeof token).toBe('string');
    const decoded = verifyAccessToken(token);
    expect(decoded.userId).toBe(payload.userId);
    expect(decoded.role).toBe(payload.role);
    const tokenTimes = jwt.decode(token) as { exp: number; iat: number };
    expect(tokenTimes.exp - tokenTimes.iat).toBe(4 * 60 * 60);
  });

  it('throws on invalid token', () => {
    expect(() => verifyAccessToken('not.a.token')).toThrow();
  });
});

describe('signRefreshToken / verifyRefreshToken', () => {
  it('signs and verifies a refresh token', () => {
    const token = signRefreshToken(payload);
    expect(typeof token).toBe('string');
    const decoded = verifyRefreshToken(token);
    expect(decoded.userId).toBe(payload.userId);
  });

  it('throws on invalid token', () => {
    expect(() => verifyRefreshToken('bad.token')).toThrow();
  });

  it('preserves an optional session id in the refresh claim', () => {
    const token = signRefreshToken({ ...payload, sessionId: 'session-123' });
    expect(verifyRefreshToken(token).sessionId).toBe('session-123');
  });
});

describe('refresh session primitives', () => {
  it('hashes refresh tokens deterministically without returning the raw token', () => {
    const token = 'refresh-token-value';
    const hash = hashRefreshToken(token);

    expect(hash).not.toBe(token);
    expect(hashRefreshToken(token)).toBe(hash);
    expect(hash).toMatch(/^[a-f0-9]{64}$/);
  });

  it('converts a JWT expiration claim to a Date', () => {
    const issuedAt = Math.floor(Date.now() / 1000);
    const token = jwt.sign({ ...payload, sessionId: 'session-123' }, 'test-secret', {
      expiresIn: 60,
    });

    const expiresAt = getTokenExpirationDate(token);
    expect(expiresAt.getTime()).toBeGreaterThan(issuedAt * 1000);
    expect(expiresAt.getTime()).toBeLessThanOrEqual((issuedAt + 60) * 1000 + 1000);
  });

  it('rejects tokens without an expiration claim', () => {
    const token = jwt.sign({ ...payload, sessionId: 'session-123' }, 'test-secret', {
      noTimestamp: true,
    });

    expect(() => getTokenExpirationDate(token)).toThrow('Token expiration is missing');
  });
});

describe('blacklist', () => {
  it('returns false for a token not in the blacklist', () => {
    expect(isRefreshTokenBlacklisted('fresh-token')).toBe(false);
  });

  it('returns true after blacklisting a token', () => {
    const token = signRefreshToken(payload);
    blacklistRefreshToken(token);
    expect(isRefreshTokenBlacklisted(token)).toBe(true);
  });
});
