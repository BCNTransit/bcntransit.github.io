import { t } from '../i18n'
import { describeError } from '../lib/errorMessages'

interface ErrorStateProps {
  error: unknown
  /** Título si el error no es de un tipo conocido (p. ej. "Error cargando la línea"). */
  fallbackTitle?: string
  fallbackMessage?: string
  onRetry?: () => void
}

/**
 * Error a pantalla completa con un mensaje amable. Tras un 429 no hay botón de reintentar: hay que
 * esperar (el mensaje dice cuánto).
 */
export function ErrorState({ error, fallbackTitle, fallbackMessage, onRetry }: ErrorStateProps) {
  const { title, message, canRetry } = describeError(error, fallbackTitle, fallbackMessage)
  return (
    <div className="state" role="alert">
      <h2 className="state__title">{title}</h2>
      <p className="state__message">{message}</p>
      {canRetry && onRetry && (
        <button type="button" className="button" onClick={onRetry}>
          {t.common.retry}
        </button>
      )}
    </div>
  )
}

export function LoadingState() {
  return (
    <p className="state state--loading" role="status">
      {t.common.loading}
    </p>
  )
}
