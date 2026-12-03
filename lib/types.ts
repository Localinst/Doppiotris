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
  hasPrivilege?: boolean
  isYou: boolean
  isBot?: boolean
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

export type TurnEvent = {
  seq: number
  passedPlayerIds: string[]
  heldPlayerIds: string[]
  soloDrawPlayerId: string | null
  boardCard: Card | null
  myPass: {
    passedCard: Card
    receivedCard: Card
    fromDeck: boolean
    fromPlayerId: string
    fromPlayerName: string
    toPlayerId: string
    toPlayerName: string
  } | null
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
  isPractice?: boolean
  board: Card[]
  myHand: Card[]
  actions: { playerId: string; type: 'hold' | 'pass' }[]
  lastTurn: TurnEvent | null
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
