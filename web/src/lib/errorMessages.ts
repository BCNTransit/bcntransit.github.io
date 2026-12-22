import { isApiError } from '../api/errors'
import { t } from '../i18n'

/** Título y mensaje para un error del cliente de API. */
export function describeError(error: unknown, fallbackTitle = t.errors.serverTitle, fallbackMessage = t.errors.serverMessage) {
  if (isApiError(error)) {
    switch (error.kind) {
      case 'rate-limited':
        return { title: t.errors.rateLimitedTitle, message: t.errors.rateLimitedMessage(error.retryAfterSeconds), canRetry: false }
      case 'network':
        return typeof navigator === 'undefined' || navigator.onLine !== false
          ? { title: t.errors.serverTitle, message: t.errors.serverMessage, canRetry: true }
          : { title: t.errors.offlineTitle, message: t.errors.offlineMessage, canRetry: true }
      case 'not-found':
        return { title: fallbackTitle, message: t.errors.notFound, canRetry: false }
      case 'misconfigured':
        return { title: t.errors.serverTitle, message: t.errors.misconfigured, canRetry: false }
    }
  }
  return { title: fallbackTitle, message: fallbackMessage, canRetry: true }
}
