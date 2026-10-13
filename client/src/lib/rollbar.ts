import Rollbar from 'rollbar'
import axios, { isAxiosError } from 'axios'
import { useAuthStore } from '@/stores/authStore'

const accessToken = import.meta.env.VITE_ROLLBAR_CLIENT_TOKEN as string | undefined
const enabled = Boolean(accessToken)

// Query strings can carry reset tokens or search terms; share-link paths carry bearer-equivalent
// tokens (app: /p/<kind>/:token, /acompanhar/:token — API: /public/<kind>/:token).
export function redactUrl(url: string): string {
  return url.split(/[?#]/)[0].replace(/(\/(?:p|public)\/[^/]+\/|\/acompanhar\/)[^/]+/, '$1[token]')
}

type TelemetryEvent = { body?: Record<string, unknown> }

// Disabled (no-op) when VITE_ROLLBAR_CLIENT_TOKEN is unset — local dev and tests.
export const rollbar = new Rollbar({
  accessToken,
  enabled,
  captureUncaught: enabled,
  captureUnhandledRejections: enabled,
  environment: import.meta.env.MODE,
  captureIp: 'anonymize',
  // Forms hold customer PII; keep typed values and console output out of telemetry breadcrumbs.
  scrubTelemetryInputs: true,
  autoInstrument: { log: false },
  payload: {
    client: { javascript: { code_version: __APP_VERSION__, source_map_enabled: true, guess_uncaught_frames: true } },
  },
  transform: (data) => {
    const request = data.request as { url?: unknown } | undefined
    if (request && typeof request.url === 'string') request.url = redactUrl(request.url)
    if (typeof data.context === 'string') data.context = redactUrl(data.context)
    const body = data.body as { telemetry?: TelemetryEvent[] } | undefined
    for (const event of body?.telemetry ?? []) {
      for (const key of ['url', 'from', 'to']) {
        const value = event.body?.[key]
        if (typeof value === 'string') event.body![key] = redactUrl(value)
      }
    }
  },
})

function syncPerson(userId: string | null): void {
  rollbar.configure({ payload: { person: { id: userId } } })
}

syncPerson(useAuthStore.getState().user?.userId ?? null)
useAuthStore.subscribe((state, prev) => {
  if (state.user?.userId !== prev.user?.userId) syncPerson(state.user?.userId ?? null)
})

// Requests that die in the browser (API down, CORS or DNS misconfigured) never reach the server's
// error handler, so report them here. Offline devices and aborted requests are expected noise.
export function reportUnreachableApi(error: unknown): Promise<never> {
  if (isAxiosError(error) && !error.response && error.code !== 'ERR_CANCELED' && navigator.onLine !== false) {
    rollbar.error('API inacessível', {
      code: error.code,
      method: error.config?.method,
      url: redactUrl(error.config?.url ?? ''),
    })
  }
  return Promise.reject(error)
}

// Plain axios carries login, refresh and password reset; the app instances register this themselves.
axios.interceptors.response.use((r) => r, reportUnreachableApi)
