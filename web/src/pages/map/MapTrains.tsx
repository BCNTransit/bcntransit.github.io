import { useEffect, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { Popup, type Map as MapLibreMap } from 'maplibre-gl'
import { ArrivalTime } from '../../components/ArrivalTime'
import { LineBadge } from '../../components/LineBadge'
import { t } from '../../i18n'
import type { MapLine } from '../../lib/map'
import { setTrainData } from './networkLayers'
import { useLiveTrains } from './useLiveTrains'

interface MapTrainsProps {
  mapRef: RefObject<MapLibreMap | null>
  /** Cambia con cada estilo cargado: hay que volver a poner los datos. */
  styleVersion: number
  line: MapLine
  /** Tren cuyo globo está abierto (tocado en el mapa). */
  selectedTrainId: string | null
  onCloseTrain: () => void
}

/**
 * Trenes estimados de la línea resaltada: los pinta en su capa y abre el globo del que se toca. Se
 * monta solo con una línea resaltada, así que sin ella no se pide nada.
 */
export function MapTrains({ mapRef, styleVersion, line, selectedTrainId, onCloseTrain }: MapTrainsProps) {
  const { trains, nowMs } = useLiveTrains(line)

  useEffect(() => {
    const map = mapRef.current
    if (!map || styleVersion === 0) return
    setTrainData(map, trains, line.color)
  }, [mapRef, styleVersion, trains, line.color])
  useEffect(() => {
    const map = mapRef.current
    return () => {
      // Al quitar el resaltado; si es que se sale del mapa, el mapa ya no existe y no hay nada que quitar
      try {
        if (map) setTrainData(map, [], '')
      } catch {
        // Mapa ya destruido
      }
    }
  }, [mapRef])

  // Globo del tren tocado: lo pinta React dentro del contenedor del Popup
  const [content] = useState(() => document.createElement('div'))
  const [popup] = useState(
    () => new Popup({ closeOnClick: false, offset: 14, maxWidth: '260px', className: 'train-popup', focusAfterOpen: false }),
  )
  useEffect(() => {
    popup.setDOMContent(content)
    popup.on('close', onCloseTrain)
    return () => {
      popup.off('close', onCloseTrain)
      popup.remove()
    }
  }, [popup, content, onCloseTrain])

  const selected = trains.find((train) => train.id === selectedTrainId) ?? null
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    if (!selected) {
      popup.remove()
      return
    }
    popup.setLngLat([selected.lng, selected.lat])
    if (!popup.isOpen()) popup.addTo(map)
  }, [mapRef, popup, selected])

  if (!selected) return null
  return createPortal(
    <div className="train-info" aria-label={t.map.trainLabel(line.name, selected.destination)}>
      <p className="train-info__title">
        <LineBadge name={line.name} color={line.color} size="small" />
        <span>{t.map.trainTowards(selected.destination)}</span>
      </p>
      <p className="train-info__next">
        {selected.atStation ? t.map.trainAtStation : t.map.trainNextStation}: <strong>{selected.nextStationName}</strong>
        {!selected.atStation && (
          <>
            {' · '}
            <ArrivalTime arrivalSeconds={selected.arrival} nowMs={nowMs} showSeconds={false} />
          </>
        )}
      </p>
      <p className="train-info__note">{t.map.trainsEstimated}</p>
    </div>,
    content,
  )
}
