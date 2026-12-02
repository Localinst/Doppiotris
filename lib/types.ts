export type Suit = 'denara' | 'spade' | 'coppe' | 'bastoni'

export type Card = {
  id: string
  suit: Suit
  rank: string
}

export type Player = {
  id: string
  name: string
  score: number
  ready: boolean
  connected: boolean
  locked: boolean
  isYou: boolean
}

export type ShowdownPlayerResult = {
  id: string
  name: string
  hand: Card[]
  title: string
  value: number
}

export type WinnerResult = {
  id: string
  name: string
  score: number
  points: number
  title: string
}

export type Room = {
  code: string
  name: string
  players: Player[]
  maxPlayers: number
  status: string
  phase: 'lobby' | 'playing' | 'showdown' | 'complete'
  hand: number
  round: number
  board: Card[]
  myHand: Card[]
  actions: { playerId: string; type: 'hold' | 'pass' }[]
  lastResult: {
    winners: WinnerResult[]
    results: ShowdownPlayerResult[]
  } | null
}

export type PublicRoom = {
  code: string
  name: string
  players: number
  maxPlayers: number
  status: string
  host: string
}
