import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router'
import { useLines } from '../api/queries'
import { LINE_NETWORKS, TRANSPORT_COLORS, TRANSPORT_NAMES, type LineNetwork } from '../api/transport'
import type { Line } from '../api/types'
import { ErrorState, LoadingState } from '../components/ErrorState'
import { LineBadge } from '../components/LineBadge'
import { t } from '../i18n'
import { groupBusLines, routeLabel, searchLines } from '../lib/lines'
import { linkTo } from '../routes'

function parseNetwork(value: string | undefined): LineNetwork | null {
  if (value === undefined) return 'metro'
  return (LINE_NETWORKS as readonly string[]).includes(value) ? (value as LineNetwork) : null
}

/** Líneas de una red. El bus, con buscador y agrupado por familias (H, V, D, Nitbus...). */
export default function LinesPage() {
  const network = parseNetwork(useParams().network)

  return (
    <section className="page">
      <h1 className="page__title">{t.lines.title}</h1>
      <nav className="chips" aria-label={t.lines.networksLabel}>
        {LINE_NETWORKS.map((n) => (
          <Link
            key={n}
            to={linkTo.networkLines(n)}
            className="chip"
            aria-current={n === network ? 'page' : undefined}
            style={{ '--chip-color': TRANSPORT_COLORS[n] } as React.CSSProperties}
          >
            <span className="chip__dot" aria-hidden="true" />
            {TRANSPORT_NAMES[n]}
          </Link>
        ))}
      </nav>
      {network ? <NetworkLines key={network} network={network} /> : <p className="page__lead">{t.lines.unknownNetwork}</p>}
    </section>
  )
}

function NetworkLines({ network }: { network: LineNetwork }) {
  const query = useLines(network)
  const [filter, setFilter] = useState('')
  const lines = query.data
  const filtered = useMemo(() => (lines && filter.trim() ? searchLines(lines, filter) : null), [lines, filter])

  if (query.isPending) return <LoadingState />
  if (query.isError) return <ErrorState error={query.error} fallbackTitle={t.lines.errorTitle} fallbackMessage={t.lines.errorMessage} onRetry={() => query.refetch()} />

  const showFilter = network === 'bus'
  const allLines = query.data
  return (
    <>
      {showFilter && (
        <input
          type="search"
          className="text-field"
          placeholder={t.lines.filterPlaceholder}
          aria-label={t.lines.filterLabel}
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
        />
      )}
      {filtered ? (
        filtered.length > 0 ? <LineList lines={filtered} /> : <p className="page__lead">{t.lines.noLinesFound}</p>
      ) : network === 'bus' ? (
        groupBusLines(allLines).map((group) => (
          <section key={group.id} className="line-group">
            <h2 className="section-title">{t.lines.busGroups[group.id] ?? t.lines.busGroups.OTHER}</h2>
            <LineList lines={group.lines} />
          </section>
        ))
      ) : (
        <LineList lines={allLines} />
      )}
    </>
  )
}

function LineList({ lines }: { lines: readonly Line[] }) {
  return (
    <ul className="list">
      {lines.map((line) => (
        <li key={line.id}>
          <Link to={linkTo.line(line.id)} className="list-item">
            <LineBadge name={line.name} color={line.color} />
            <span className="list-item__text">
              <span className="list-item__title">{routeLabel(line)}</span>
            </span>
            {line.has_alerts && (
              <span className="alert-dot" title={t.station.alertsTitle} aria-label={t.station.alertsTitle}>
                !
              </span>
            )}
          </Link>
        </li>
      ))}
    </ul>
  )
}
