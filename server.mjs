import { createServer } from 'node:http'
import next from 'next'
import { Server } from 'socket.io'
import { randomInt } from 'node:crypto'
import { RANKS, SUITS, rankHand } from './lib/doppio-tris.mjs'

const dev = process.env.NODE_ENV !== 'production'
const hostname = '0.0.0.0'
const port = Number(process.env.PORT || 3000)
const app = next({ dev, hostname, port })
const handle = app.getRequestHandler()
const rooms = new Map()

const freshDeck = () => {
  const deck = SUITS.flatMap((suit) => RANKS.map((rank) => ({ id: `${suit}-${rank}`, suit, rank })))
  for (let i = deck.length - 1; i > 0; i--) {
    const j = randomInt(i + 1)
    ;[deck[i], deck[j]] = [deck[j], deck[i]]
  }
  return deck
}

const publicRoom = (room) => ({
  code: room.code,
  name: room.name,
  players: room.players.length,
  maxPlayers: room.maxPlayers,
  status: room.status,
  host: room.players[0]?.name,
})

const getPublicRooms = () =>
  [...rooms.values()].filter((r) => !r.isPrivate && r.status === 'waiting').map(publicRoom)

const roomState = (room, viewerId) => ({
  ...publicRoom(room),
  players: room.players.map(({ id, name, score, ready, connected, locked }) => ({
    id,
    name,
    score,
    ready,
    connected,
    locked,
    isYou: id === viewerId,
  })),
  phase: room.phase,
  hand: room.hand,
  round: room.round,
  board: room.board,
  myHand: room.players.find((p) => p.id === viewerId)?.hand || [],
  actions: room.actions.map(({ playerId, type }) => ({ playerId, type })),
  lastResult: room.lastResult,
})

const emitRoom = (io, room) =>
  room.players.forEach((p) => io.to(p.id).emit('room:state', roomState(room, p.id)))

const codeFor = () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let code = ''
  for (let i = 0; i < 5; i++) code += chars[randomInt(chars.length)]
  return rooms.has(code) ? codeFor() : code
}

function dealHand(room) {
  room.status = 'playing'
  room.phase = 'playing'
  room.round = 1
  room.deck = freshDeck()
  room.board = []
  room.actions = []
  room.lastResult = null
  room.players.forEach((p) => {
    p.hand = [room.deck.pop(), room.deck.pop(), room.deck.pop()]
    p.locked = false
  })
}

function resolveTurn(room) {
  if (room.actions.length < room.players.length || room.players.length === 0) return false

  const actionByPlayer = new Map(room.actions.map((a) => [a.playerId, a]))
  const passers = room.players
    .map((player) => ({ player, action: actionByPlayer.get(player.id) }))
    .filter(({ action }) => action?.type === 'pass')

  if (passers.length > 0) {
    const sent = passers.map(({ player, action }) => ({
      player,
      card: player.hand[action.cardIndex],
    }))
    sent.forEach(({ player, card }) => {
      const idx = player.hand.findIndex((c) => c.id === card.id)
      if (idx !== -1) player.hand.splice(idx, 1)
    })
    sent.forEach(({ card }, i) => {
      const recipient = sent[(i + 1) % sent.length].player
      recipient.hand.push(card)
    })
  }

  room.actions
    .filter((a) => a.type === 'hold')
    .forEach((a) => {
      const p = room.players.find((pl) => pl.id === a.playerId)
      if (p) p.locked = true
    })

  room.board.push(room.deck.pop())
  room.actions = []

  if (room.board.length >= 3) {
    room.phase = 'showdown'
    room.status = 'finished'
    room.lastResult = settle(room)
  } else {
    room.round += 1
  }

  return true
}

function settle(room) {
  const results = room.players.map((p) => ({
    id: p.id,
    name: p.name,
    hand: p.hand,
    ...rankHand([...p.hand, ...room.board]),
  }))
  const best = Math.max(...results.map((r) => r.value))
  const winners = results.filter((r) => r.value === best)
  winners.forEach((w) => {
    const p = room.players.find((x) => x.id === w.id)
    if (p) p.score += best
  })
  room.lastResult = {
    winners: winners.map((w) => {
      const p = room.players.find((x) => x.id === w.id)
      return { id: w.id, name: w.name, score: p?.score || 0, points: best, title: w.title }
    }),
    results,
  }
  if (room.players.some((p) => p.score >= 25)) room.phase = 'complete'
  return room.lastResult
}

await app.prepare()
const httpServer = createServer((req, res) => handle(req, res))
const io = new Server(httpServer, { cors: { origin: process.env.CLIENT_ORIGIN?.split(',') || true } })

io.on('connection', (socket) => {
  socket.emit('rooms:list', getPublicRooms())

  socket.on('rooms:list:request', () => socket.emit('rooms:list', getPublicRooms()))

  socket.on('room:create', ({ name, playerName, playerToken, maxPlayers, isPrivate }, reply = () => {}) => {
    const code = codeFor()
    const token =
      typeof playerToken === 'string' && playerToken.length >= 16 && playerToken.length <= 128
        ? playerToken
        : socket.id
    const room = {
      code,
      name: (name || 'Tavolo napoletano').trim().slice(0, 32) || 'Tavolo napoletano',
      maxPlayers: Math.min(6, Math.max(2, Number(maxPlayers) || 4)),
      isPrivate: Boolean(isPrivate),
      status: 'waiting',
      phase: 'lobby',
      hand: 0,
      round: 0,
      deck: [],
      board: [],
      actions: [],
      players: [
        {
          id: socket.id,
          playerToken: token,
          name: (playerName || 'Giocatore').trim().slice(0, 18) || 'Giocatore',
          score: 0,
          ready: true,
          connected: true,
          locked: false,
          hand: [],
        },
      ],
      lastResult: null,
    }
    rooms.set(code, room)
    socket.join(code)
    reply({ ok: true, code })
    emitRoom(io, room)
    io.emit('rooms:list', getPublicRooms())
  })

  socket.on('room:join', ({ code, playerName, playerToken }, reply = () => {}) => {
    const room = rooms.get(String(code || '').trim().toUpperCase())
    const token =
      typeof playerToken === 'string' && playerToken.length >= 16 && playerToken.length <= 128
        ? playerToken
        : socket.id
    if (!room) return reply({ ok: false, error: 'Tavolo non trovato o codice non valido.' })

    const existingPlayer = room.players.find((player) => player.playerToken === token)
    if (existingPlayer) {
      const previousId = existingPlayer.id
      existingPlayer.id = socket.id
      existingPlayer.name = (playerName || existingPlayer.name).trim().slice(0, 18) || existingPlayer.name
      existingPlayer.connected = true
      room.actions.forEach((action) => {
        if (action.playerId === previousId) action.playerId = socket.id
      })
      socket.join(room.code)
      reply({ ok: true, code: room.code })
      emitRoom(io, room)
      io.emit('rooms:list', getPublicRooms())
      return
    }

    if (room.status !== 'waiting') return reply({ ok: false, error: 'La partita è già iniziata.' })
    if (room.players.length >= room.maxPlayers) return reply({ ok: false, error: 'Questo tavolo è al completo.' })

    const player = {
      id: socket.id,
      playerToken: token,
      name: (playerName || 'Giocatore').trim().slice(0, 18) || 'Giocatore',
      score: 0,
      ready: true,
      connected: true,
      locked: false,
      hand: [],
    }
    room.players.push(player)
    socket.join(room.code)
    reply({ ok: true, code: room.code })
    emitRoom(io, room)
    io.emit('rooms:list', getPublicRooms())
  })

  socket.on('room:resume', ({ code, playerToken }, reply = () => {}) => {
    const room = rooms.get(String(code || '').trim().toUpperCase())
    const player = room?.players.find((entry) => entry.playerToken === playerToken)
    if (!room || !player) return reply({ ok: false, error: 'La sessione del tavolo non è più disponibile.' })
    const previousId = player.id
    player.id = socket.id
    player.connected = true
    room.actions.forEach((action) => {
      if (action.playerId === previousId) action.playerId = socket.id
    })
    socket.join(room.code)
    reply({ ok: true, code: room.code })
    emitRoom(io, room)
    io.emit('rooms:list', getPublicRooms())
  })

  socket.on('room:leave', ({ code }) => {
    const room = rooms.get(code)
    if (!room) return
    room.players = room.players.filter((player) => player.id !== socket.id)
    room.actions = room.actions.filter((action) => action.playerId !== socket.id)
    socket.leave(code)

    if (!room.players.length) {
      rooms.delete(code)
    } else {
      if (room.phase === 'playing' && room.players.length < 2) {
        room.phase = 'lobby'
        room.status = 'waiting'
        room.round = 0
        room.board = []
        room.actions = []
        room.lastResult = null
        room.players.forEach((p) => {
          p.hand = []
          p.locked = false
        })
      } else if (room.phase === 'playing') {
        resolveTurn(room)
      }
      emitRoom(io, room)
    }
    io.emit('rooms:list', getPublicRooms())
  })

  socket.on('room:start', ({ code }, reply = () => {}) => {
    const room = rooms.get(code)
    if (!room || room.players[0]?.id !== socket.id) {
      return reply({ ok: false, error: 'Solo chi ha creato il tavolo può iniziare.' })
    }
    if (room.players.length < 2) {
      return reply({ ok: false, error: 'Servono almeno 2 giocatori per iniziare.' })
    }
    room.hand = 1
    dealHand(room)
    emitRoom(io, room)
    io.emit('rooms:list', getPublicRooms())
    reply({ ok: true })
  })

  socket.on('room:next-hand', ({ code }, reply = () => {}) => {
    const room = rooms.get(code)
    if (!room || room.phase !== 'showdown' || room.players[0]?.id !== socket.id) {
      return reply({ ok: false, error: 'Solo chi ha creato il tavolo può distribuire.' })
    }
    room.hand += 1
    dealHand(room)
    emitRoom(io, room)
    reply({ ok: true })
  })

  socket.on('room:rematch', ({ code }, reply = () => {}) => {
    const room = rooms.get(code)
    if (!room || room.phase !== 'complete' || room.players[0]?.id !== socket.id) {
      return reply({ ok: false, error: 'Solo chi ha creato il tavolo può avviare una nuova partita.' })
    }
    room.players.forEach((p) => {
      p.score = 0
    })
    room.hand = 1
    dealHand(room)
    emitRoom(io, room)
    reply({ ok: true })
  })

  socket.on('game:action', ({ code, type, cardIndex }, reply = () => {}) => {
    const room = rooms.get(code)
    const player = room?.players.find((p) => p.id === socket.id)
    if (!room || room.phase !== 'playing' || !player || room.actions.some((a) => a.playerId === socket.id)) {
      return reply({ ok: false, error: 'Azione non disponibile.' })
    }
    if (!['hold', 'pass'].includes(type) || (type === 'pass' && player.locked)) {
      return reply({ ok: false, error: 'Scelta non valida.' })
    }
    if (type === 'pass' && (!Number.isInteger(cardIndex) || cardIndex < 0 || cardIndex > 2)) {
      return reply({ ok: false, error: 'Seleziona una carta.' })
    }
    room.actions.push({ playerId: socket.id, type, cardIndex })
    resolveTurn(room)
    emitRoom(io, room)
    reply({ ok: true })
  })

  socket.on('disconnect', () => {
    for (const room of rooms.values()) {
      const p = room.players.find((pl) => pl.id === socket.id)
      if (p) {
        p.connected = false
        emitRoom(io, room)
      }
    }
  })
})

httpServer.listen(port, hostname, () => console.log(`> Server pronto su http://${hostname}:${port}`))
