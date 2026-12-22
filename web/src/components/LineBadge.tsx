import { lineColor } from '../api/transport'
import { textColorOn } from '../lib/color'
import { lineBadgeLabel } from '../lib/lines'

interface LineBadgeProps {
  name: string
  color?: string | null
  size?: 'small' | 'medium' | 'large'
}

/** Pastilla con el color y el nombre de la línea. */
export function LineBadge({ name, color, size = 'medium' }: LineBadgeProps) {
  const background = lineColor(color)
  return (
    <span className={`line-badge line-badge--${size}`} style={{ background, color: textColorOn(background) }}>
      {lineBadgeLabel(name)}
    </span>
  )
}
