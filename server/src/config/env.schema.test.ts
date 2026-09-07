import { envSchema } from './env.schema';

const validEnv = {
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
  JWT_ACCESS_SECRET: 'a'.repeat(32),
  JWT_REFRESH_SECRET: 'b'.repeat(32),
  JWT_ACCESS_EXPIRES_IN: '15m',
  JWT_REFRESH_EXPIRES_IN: '7d',
  CORS_ORIGIN: 'http://localhost:5173',
  NODE_ENV: 'test' as const,
  CLOUDINARY_CLOUD_NAME: 'my-cloud',
  CLOUDINARY_API_KEY: 'my-api-key',
  CLOUDINARY_API_SECRET: 'my-api-secret',
  IMAGEKIT_PUBLIC_KEY: 'public_test-key',
  IMAGEKIT_PRIVATE_KEY: 'private_test-key',
  IMAGEKIT_URL_ENDPOINT: 'https://ik.imagekit.io/test-account',
  STRIPE_SECRET_KEY: 'sk_test_fake',
  STRIPE_PRICE_ID: 'price_fake',
  STRIPE_WEBHOOK_SECRET: 'whsec_fakefakefakefakefakefakefake',
  FRONTEND_URL: 'http://localhost:5173',
  GMAIL_USER: 'test@example.com',
  GMAIL_APP_PASSWORD: 'test-app-password',
};

describe('envSchema', () => {
  it('accepts a fully valid env object', () => {
    const result = envSchema.safeParse(validEnv);
    expect(result.success).toBe(true);
  });

  it('accepts the complete non-secret test environment contract', () => {
    const result = envSchema.safeParse({
      ...validEnv,
      DATABASE_URL: 'postgresql://postgres:postgres@localhost:5433/constru_manager_test',
      JWT_ACCESS_SECRET: 'test-access-secret-padding-padding-padding',
      JWT_REFRESH_SECRET: 'test-refresh-secret-padding-padding-padding',
      CLOUDINARY_CLOUD_NAME: 'test-cloud',
      CLOUDINARY_API_KEY: 'test-api-key',
      CLOUDINARY_API_SECRET: 'test-api-secret',
      STRIPE_SECRET_KEY: 'sk_test_fake_key',
      STRIPE_PRICE_ID: 'price_test_fake',
      STRIPE_WEBHOOK_SECRET: 'whsec_test_secret_padding_padding_padding',
      FRONTEND_URL: 'http://localhost:5173',
      GMAIL_USER: 'test@example.com',
      GMAIL_APP_PASSWORD: 'test-app-password',
    });

    expect(result.success).toBe(true);
  });

  it('rejects when DATABASE_URL is missing', () => {
    const { DATABASE_URL: _, ...rest } = validEnv;
    const result = envSchema.safeParse(rest);
    expect(result.success).toBe(false);
  });

  it('rejects JWT_ACCESS_SECRET shorter than 32 chars', () => {
    const result = envSchema.safeParse({ ...validEnv, JWT_ACCESS_SECRET: 'short' });
    expect(result.success).toBe(false);
  });

  it('rejects JWT_REFRESH_SECRET shorter than 32 chars', () => {
    const result = envSchema.safeParse({ ...validEnv, JWT_REFRESH_SECRET: 'short' });
    expect(result.success).toBe(false);
  });

  it('rejects invalid NODE_ENV value', () => {
    const result = envSchema.safeParse({ ...validEnv, NODE_ENV: 'staging' });
    expect(result.success).toBe(false);
  });

  it('rejects invalid DATABASE_URL format', () => {
    const result = envSchema.safeParse({ ...validEnv, DATABASE_URL: 'not-a-url' });
    expect(result.success).toBe(false);
  });
});
