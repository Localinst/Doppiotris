import type { Card } from '@/lib/types'
import { RANK_NAMES, SUIT_NAMES } from '@/lib/doppio-tris.mjs'
import { SuitMark } from './SuitMark'

const PIP_LAYOUTS: Record<string, Array<[number, number, boolean?]>> = {
  '2': [
    [50, 26],
    [50, 74, true],
  ],
  '3': [
    [50, 22],
    [50, 50],
    [50, 78, true],
  ],
  '4': [
    [34, 26],
    [66, 26],
    [34, 74, true],
    [66, 74, true],
  ],
  '5': [
    [33, 24],
    [67, 24],
    [50, 50],
    [33, 76, true],
    [67, 76, true],
  ],
  '6': [
    [33, 23],
    [67, 23],
    [33, 50],
    [67, 50],
    [33, 77, true],
    [67, 77, true],
  ],
  '7': [
    [33, 22],
    [67, 22],
    [50, 38],
    [33, 55],
    [67, 55],
    [33, 78, true],
    [67, 78, true],
  ],
}

function CourtFigureEmblem({ rank }: { rank: string }) {
  if (rank === '10') {
    return (
      <svg viewBox="0 0 36 24" aria-hidden="true" className="court-emblem">
        <path
          d="M4 19L7 7l6.5 5.5L18 4l4.5 8.5L29 7l3 12H4Z"
          fill="#DFAA3E"
          stroke="#6A4512"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <rect x="5" y="19" width="26" height="3" rx="1" fill="#A63429" stroke="#6A4512" strokeWidth="1" />
      </svg>
    )
  }
  if (rank === '9') {
    return (
      <svg viewBox="0 0 36 28" aria-hidden="true" className="court-emblem">
        <path
          d="M11 23c.5-4.5 2-7.5 3.8-10.2-2.2.2-4.3-.4-5.4-1.8 1-2.5 3.6-4.7 6.8-5.8l2-2.7 1.8 2.2c3.8.7 6.5 3.4 6.5 7.4 0 4.6-2.5 8-3.2 10.9H11Z"
          fill="#C58E36"
          stroke="#4F3412"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <circle cx="15.5" cy="9.5" r="1.1" fill="#4F3412" />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 36 26" aria-hidden="true" className="court-emblem">
      <path
        d="M8 19c1.2-6 5-11 10-14 5 3 8.8 8 10 14H8Z"
        fill="#B33B2E"
        stroke="#5E1D15"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <circle cx="18" cy="12" r="3.4" fill="#F4D387" stroke="#5E1D15" strokeWidth="1.2" />
    </svg>
  )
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
      <div
        className={`ncard ncard-back ncard-${size}`}
        aria-label="Carta napoletana coperta"
      >
        <div className="ncard-back-inner">
          <div className="ncard-back-medallion" />
        </div>
      </div>
    )
  }

  const isRed = card.suit === 'denara' || card.suit === 'coppe'
  const isCourt = card.rank === '8' || card.rank === '9' || card.rank === '10'
  const isAce = card.rank === 'A'
  const pips = PIP_LAYOUTS[card.rank]
  const rankLabel = RANK_NAMES[card.rank as keyof typeof RANK_NAMES] || card.rank
  const suitLabel = SUIT_NAMES[card.suit as keyof typeof SUIT_NAMES] || card.suit

  const content = (
    <>
      <span className="ncard-frame" aria-hidden="true" />
      <span className="ncard-corner ncard-corner-tl">
        <b>{card.rank}</b>
        <SuitMark suit={card.suit} />
      </span>

      <span className="ncard-face">
        {isAce && (
          <span className="ncard-ace">
            <span className="ncard-ace-ring" />
            <SuitMark suit={card.suit} className="ncard-ace-suit" />
          </span>
        )}

        {isCourt && (
          <span className="ncard-court">
            <CourtFigureEmblem rank={card.rank} />
            <SuitMark suit={card.suit} className="ncard-court-suit" />
            <span className="ncard-court-title">{rankLabel}</span>
          </span>
        )}

        {pips && (
          <span className="ncard-pips" aria-hidden="true">
            {pips.map(([x, y, flip], idx) => (
              <span
                key={idx}
                className={`ncard-pip ${flip ? 'is-flipped' : ''}`}
                style={{ left: `${x}%`, top: `${y}%` }}
              >
                <SuitMark suit={card.suit} />
              </span>
            ))}
          </span>
        )}
      </span>

      <span className="ncard-corner ncard-corner-br" aria-hidden="true">
        <b>{card.rank}</b>
        <SuitMark suit={card.suit} />
      </span>

      {badge && <span className="ncard-badge">{badge}</span>}
    </>
  )

  const classes = `ncard ncard-${size} ${isRed ? 'ncard-red' : 'ncard-ink'} ${
    selected ? 'ncard-selected' : ''
  } ${onClick && !disabled ? 'ncard-interactive' : ''}`

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-label={`${rankLabel} di ${suitLabel}`}
        aria-pressed={selected}
        className={classes}
      >
        {content}
      </button>
    )
  }

  return (
    <div className={classes} aria-label={`${rankLabel} di ${suitLabel}`}>
      {content}
    </div>
  )
}
