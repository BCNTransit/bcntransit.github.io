import { useState } from 'react'
import { config } from '../config'
import { t } from '../i18n'
import { CloseIcon } from './Icons'

const DISMISSED_KEY = 'bcntransit.appBannerDismissed'

function readDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISSED_KEY) === '1'
  } catch {
    // Almacenamiento bloqueado (modo privado estricto): se muestra y ya
    return false
  }
}

/** Aviso discreto para descargar la app de Android. Se puede ocultar y no vuelve a salir. */
export function AppBanner() {
  const [dismissed, setDismissed] = useState(readDismissed)

  if (dismissed) return null

  const dismiss = () => {
    setDismissed(true)
    try {
      localStorage.setItem(DISMISSED_KEY, '1')
    } catch {
      // Sin almacenamiento solo se oculta en esta visita
    }
  }

  return (
    <aside className="app-banner" aria-label={t.appBanner.title}>
      <img className="app-banner__logo" src={`${import.meta.env.BASE_URL}bcn_transit.png`} alt="" width={32} height={32} />
      <span className="app-banner__text">
        <span className="app-banner__title">{t.appBanner.title}</span>
        <span className="app-banner__subtitle">{t.appBanner.text}</span>
      </span>
      <a className="app-banner__cta" href={config.playStoreUrl} target="_blank" rel="noopener">
        {t.appBanner.cta}
      </a>
      <button type="button" className="icon-button" onClick={dismiss} aria-label={t.appBanner.dismiss} title={t.appBanner.dismiss}>
        <CloseIcon size={20} />
      </button>
    </aside>
  )
}
