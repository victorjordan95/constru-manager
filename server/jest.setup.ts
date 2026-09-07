import { config } from 'dotenv';

// Prefer the explicit test environment. Existing process variables still win
// because dotenv does not overwrite values already present in the process.
config({ path: '.env.test' });

process.env.DATABASE_URL ??= 'postgresql://postgres:postgres@localhost:5433/constru_manager_test';
process.env.JWT_ACCESS_SECRET ??= 'test-access-secret-padding-padding-padding';
process.env.JWT_REFRESH_SECRET ??= 'test-refresh-secret-padding-padding-padding';
process.env.JWT_ACCESS_EXPIRES_IN ??= '4h';
process.env.JWT_REFRESH_EXPIRES_IN ??= '7d';
process.env.CORS_ORIGIN ??= 'http://localhost:5173';
process.env.TRUST_PROXY_HOPS ??= '1';
process.env.NODE_ENV ??= 'test';
process.env.CLOUDINARY_CLOUD_NAME ??= 'test-cloud';
process.env.CLOUDINARY_API_KEY ??= 'test-api-key';
process.env.CLOUDINARY_API_SECRET ??= 'test-api-secret';
process.env.IMAGEKIT_PUBLIC_KEY ??= 'public_test-key';
process.env.IMAGEKIT_PRIVATE_KEY ??= 'private_test-key';
process.env.IMAGEKIT_URL_ENDPOINT ??= 'https://ik.imagekit.io/test-account';
process.env.STRIPE_SECRET_KEY ??= 'sk_test_fake_key';
process.env.STRIPE_PRICE_ID ??= 'price_test_fake';
process.env.STRIPE_WEBHOOK_SECRET ??= 'whsec_test_secret_padding_padding_padding';
process.env.FRONTEND_URL ??= 'http://localhost:5173';
process.env.GMAIL_USER ??= 'test@example.com';
process.env.GMAIL_APP_PASSWORD ??= 'test-app-password';

// Keep the developer environment as a source for optional local values only.
config({ path: '.env' });
