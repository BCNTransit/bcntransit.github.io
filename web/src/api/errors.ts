/** Errores del cliente de API, para que la UI muestre un mensaje acorde y TanStack Query sepa si reintentar. */

export type ApiErrorKind =
  /** Sin respuesta: sin conexión, CORS o un 500 (llegan sin cabeceras CORS y el navegador los ve así). */
  | 'network'
  /** 429: límite de peticiones por IP. `retryAfterSeconds` dice cuándo volver a probar. */
  | 'rate-limited'
  | 'not-found'
  /** Cualquier otro estado HTTP no correcto (403, 5xx con CORS, respuesta ilegible...). */
  | 'server'
  /** Falta VITE_API_BASE_URL en el build. */
  | 'misconfigured'

export class ApiError extends Error {
  readonly kind: ApiErrorKind
  readonly status: number | null
  readonly retryAfterSeconds: number | null

  constructor(kind: ApiErrorKind, message: string, options: { status?: number | null; retryAfterSeconds?: number | null } = {}) {
    super(message)
    this.name = 'ApiError'
    this.kind = kind
    this.status = options.status ?? null
    this.retryAfterSeconds = options.retryAfterSeconds ?? null
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError
}

/** `Retry-After` en segundos (el backend lo manda así); acepta también una fecha HTTP. */
export function parseRetryAfter(value: string | null, now = Date.now()): number | null {
  if (!value) return null
  const seconds = Number(value)
  if (Number.isFinite(seconds)) return Math.max(0, Math.ceil(seconds))
  const date = Date.parse(value)
  if (Number.isNaN(date)) return null
  return Math.max(0, Math.ceil((date - now) / 1000))
}

/**
 * Política de reintentos de TanStack Query: solo los errores de red, y una vez. Nunca un 429
 * (reintentar en bucle es justo lo que el límite quiere evitar) ni un 4xx.
 */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (failureCount >= 1) return false
  return isApiError(error) && error.kind === 'network'
}
