import Rollbar from 'rollbar';
import { env } from '../config/env';

// No-op without a token, and always under jest (jest.setup also loads the dev .env).
const enabled = Boolean(env.ROLLBAR_SERVER_TOKEN) && env.NODE_ENV !== 'test';

export const rollbar = new Rollbar({
  accessToken: env.ROLLBAR_SERVER_TOKEN,
  enabled,
  environment: env.NODE_ENV,
  captureUncaught: enabled,
  captureUnhandledRejections: enabled,
  // Keep Node's default crash-on-uncaught semantics; the process manager restarts us.
  exitOnUncaughtException: true,
  captureIp: 'anonymize',
  // Allowlist request data: bodies (stored by Rollbar as POST/PUT/...) and query strings carry
  // customer PII, and /public/<kind>/:token paths carry bearer-equivalent share tokens.
  // Headers stay; Rollbar's default scrubHeaders already drops authorization/cookie.
  transform: (data) => {
    const request = data.request as Record<string, unknown> | undefined;
    if (!request) return;
    data.request = {
      method: request.method,
      headers: request.headers,
      user_ip: request.user_ip,
      url: typeof request.url === 'string' ? redactUrl(request.url) : undefined,
    };
  },
});

export function redactUrl(url: string): string {
  return url.split('?')[0].replace(/(\/public\/[^/]+\/)[^/]+/, '$1[token]');
}
