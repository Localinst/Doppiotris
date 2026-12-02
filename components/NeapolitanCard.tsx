import type { Card, Suit } from '@/lib/types'
import { RANK_NAMES, SUIT_NAMES } from '@/lib/doppio-tris.mjs'

const SUIT_FILE_CODE: Record<Suit, string> = {
  bastoni: 'b',
  coppe: 'c',
  denara: 'd',
  spade: 's',
}

export function getCardImageSrc(card: Card): string {
  const rankNum = card.rank === 'A' ? '1' : card.rank
  const suitCode = SUIT_FILE_CODE[card.suit] || 'd'
  return `/cards/napoletane/${rankNum}${suitCode}.jpg`
}

export function NeapolitanCard({
  card,
  back = false,
  selected = false,
  onClick,
  size = 'md',
  disabled = false,
  badge,
}: {
  card?: Card
  back?: boolean
  selected?: boolean
  onClick?: () => void
  size?: 'xs' | 'sm' | 'md' | 'lg'
  disabled?: boolean
  badge?: string
}) {
  if (back || !card) {
    return (
      <div className={`ncard ncard-back ncard-${size}`} aria-label="Carta napoletana coperta">
        <img
          src="/cards/napoletane/bg.jpg"
          alt="Retro carta napoletana"
          className="ncard-img"
          draggable={false}
        />
      </div>
    )
  }

  const rankLabel = RANK_NAMES[card.rank as keyof typeof RANK_NAMES] || card.rank
  const suitLabel = SUIT_NAMES[card.suit as keyof typeof SUIT_NAMES] || card.suit
  const fullLabel = `${rankLabel} di ${suitLabel}`
  const imgSrc = getCardImageSrc(card)

  const classes = `ncard ncard-${size} ${selected ? 'ncard-selected' : ''} ${
    onClick && !disabled ? 'ncard-interactive' : ''
  }`

  const inner = (
    <>
      <img src={imgSrc} alt={fullLabel} className="ncard-img" draggable={false} />
      {badge && <span className="ncard-badge">{badge}</span>}
    </>
  )

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        title={fullLabel}
        aria-label={fullLabel}
        aria-pressed={selected}
        className={classes}
      >
        {inner}
      </button>
    )
  }

  return (
    <div className={classes} title={fullLabel} aria-label={fullLabel}>
      {inner}
    </div>
  )
}
