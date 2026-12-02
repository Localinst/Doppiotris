import type { Suit } from '@/lib/types'

export function SuitMark({ suit, className = '' }: { suit: Suit | string; className?: string }) {
  if (suit === 'denara') {
    return (
      <svg viewBox="0 0 32 32" aria-hidden="true" className={`suit-mark suit-denara ${className}`}>
        <circle cx="16" cy="16" r="12.5" fill="#DFAA3E" stroke="#8C5916" strokeWidth="1.4" />
        <circle cx="16" cy="16" r="9.4" fill="none" stroke="#8C5916" strokeWidth="1" strokeDasharray="2 1.6" />
        <path
          d="M16 6.8l2.1 5.1 5.4.4-4.1 3.5 1.3 5.3-4.7-2.9-4.7 2.9 1.3-5.3-4.1-3.5 5.4-.4Z"
          fill="#F9E5A3"
          stroke="#8C5916"
          strokeWidth="1.1"
          strokeLinejoin="round"
        />
        <circle cx="16" cy="16" r="2.2" fill="#A63429" />
      </svg>
    )
  }

  if (suit === 'coppe') {
    return (
      <svg viewBox="0 0 32 32" aria-hidden="true" className={`suit-mark suit-coppe ${className}`}>
        <path
          d="M7.5 6.5h17l-1.4 7.6a7.1 7.1 0 0 1-14.2 0L7.5 6.5Z"
          fill="#B33B2E"
          stroke="#6A1E16"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <path d="M9.5 9.2h13" stroke="#F4D387" strokeWidth="1.3" strokeLinecap="round" />
        <path d="M16 19.6v5.2" stroke="#6A1E16" strokeWidth="2.4" strokeLinecap="round" />
        <ellipse cx="16" cy="21.5" rx="2.7" ry="1.4" fill="#DFAA3E" stroke="#6A1E16" strokeWidth="1.1" />
        <path d="M10.5 26.2h11" stroke="#6A1E16" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M12 24.8h8l1.2 1.5H10.8l1.2-1.5Z" fill="#DFAA3E" stroke="#6A1E16" strokeWidth="1.1" />
      </svg>
    )
  }

  if (suit === 'spade') {
    return (
      <svg viewBox="0 0 32 32" aria-hidden="true" className={`suit-mark suit-spade ${className}`}>
        <path
          d="M23.8 5.2c-4.5 1.8-8.7 5.8-12 11.1l2.8 2.8c5.3-3.3 9.3-7.5 11.1-12l-1.9-1.9Z"
          fill="#355162"
          stroke="#192933"
          strokeWidth="1.3"
          strokeLinejoin="round"
        />
        <path d="M13.5 17.5 22.8 8.2" stroke="#DCE6EB" strokeWidth="1.1" strokeLinecap="round" />
        <path
          d="M8.5 16.5c2.2 2.2 4.8 4.8 7 7"
          stroke="#B78B36"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <path d="M10.6 21.4 6.8 25.2" stroke="#6B3D24" strokeWidth="2.6" strokeLinecap="round" />
        <circle cx="6.2" cy="25.8" r="1.8" fill="#DFAA3E" stroke="#192933" strokeWidth="1" />
      </svg>
    )
  }

  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={`suit-mark suit-bastoni ${className}`}>
      <path
        d="M9.6 25.4c2.1-6.5 6.8-13.2 12.6-19l2.6 2.1c-4.4 6.2-8.4 12.6-11.2 18.6l-4-1.7Z"
        fill="#7C532D"
        stroke="#3E2814"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      <path d="M13 18.8l3.5-1.3M15.8 14.3l-2.6-1.5M19.2 10.6l3 1.1" stroke="#4D7048" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="22.8" cy="12" r="1.3" fill="#5E8557" />
      <circle cx="12.6" cy="12.6" r="1.2" fill="#5E8557" />
      <path d="M9.1 24.8l4.9 2.1" stroke="#C5933E" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  )
}
