import { useCallback, useEffect, useSyncExternalStore } from 'react'
import type { Coords } from '../api/queries'

export type GeolocationState =
  | { status: 'idle' }
  | { status: 'locating' }
  | { status: 'ready'; coords: Coords }
  /** Sin permiso, sin señal o navegador sin geolocalización. */
  | { status: 'unavailable' }

// Un solo estado para toda la web: al volver a la pestaña no se pregunta otra vez
let state: GeolocationState = { status: 'idle' }
const listeners = new Set<() => void>()

function setState(next: GeolocationState) {
  state = next
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** ~10 m: suficiente para "cerca de ti", y la misma clave de caché aunque el GPS baile un poco. */
const round = (value: number) => Math.round(value * 10_000) / 10_000

function locate() {
  if (state.status === 'locating') return
  if (!('geolocation' in navigator)) {
    setState({ status: 'unavailable' })
    return
  }
  setState({ status: 'locating' })
  navigator.geolocation.getCurrentPosition(
    (position) => setState({ status: 'ready', coords: { lat: round(position.coords.latitude), lon: round(position.coords.longitude) } }),
    () => setState({ status: 'unavailable' }),
    { enableHighAccuracy: false, timeout: 10_000, maximumAge: 60_000 },
  )
}

/**
 * Ubicación del usuario, solo cuando la pide (el navegador pregunta el permiso). Si ya lo dio antes,
 * se usa sin preguntar.
 */
export function useGeolocation() {
  const current = useSyncExternalStore(subscribe, () => state, () => state)

  useEffect(() => {
    if (state.status !== 'idle' || !navigator.permissions) return
    navigator.permissions
      .query({ name: 'geolocation' })
      .then((permission) => {
        if (permission.state === 'granted') locate()
      })
      .catch(() => {
        // Sin API de permisos: se espera a que lo pida
      })
  }, [])

  const request = useCallback(() => locate(), [])
  return { ...current, request } as GeolocationState & { request: () => void }
}
