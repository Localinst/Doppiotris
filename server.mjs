import { createServer } from 'node:http'
import next from 'next'
import { Server } from 'socket.io'
import { randomInt } from 'node:crypto'
import { RANKS, SUITS, chooseBotAction, compareShowdownResults, rankHand } from './lib/doppio-tris.mjs'

const dev = process.env.NODE_ENV !== 'production'
const hostname = '0.0.0.0'
const port = Number(process.env.PORT || 3000)
const app = next({ dev, hostname, port })
const handle = app.getRequestHandler()
const rooms = new Map()
const botTimers = new Map()

const BOT_NAMES = ['Ciro', 'Elena', 'Marco', 'Sofia', 'Luca', 'Giulia', 'Antonio', 'Chiara', 'Matteo', 'Rosa']

function createBotsForRoom(room, count) {
  const usedNames = new Set(room.players.map((p) => p.name.toLowerCase()))
  const availableNames = BOT_NAMES.filter((name) => !usedNames.has(name.toLowerCase()))
  const created = []
  for (let i = 0; i < count; i++) {
    const botName = availableNames[i] || `Bot ${i + 1}`
    created.push({
      id: `bot-${room.code}-${Date.now()}-${i + 1}`,
      playerToken: `bot-token-${room.code}-${i + 1}`,
      name: botName,
      score: 0,
      ready: true,
      connected: true,
      locked: false,
      hasPrivilege: false,
      isBot: true,
      hand: [],
    })
  }
  return created
}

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

const roomState = (room, viewerId) => {
  const lastTurn = room.lastTurn
    ? {
        seq: room.lastTurn.seq,
        passedPlayerIds: room.lastTurn.passedPlayerIds,
        heldPlayerIds: room.lastTurn.heldPlayerIds,
        soloDrawPlayerId: room.lastTurn.soloDrawPlayerId,
        boardCard: room.lastTurn.boardCard,
        myPass: room.lastTurn.passByPlayer.get(viewerId) || null,
      }
    : null

  return {
    ...publicRoom(room),
    players: room.players.map(({ id, name, score, ready, connected, locked, hasPrivilege, isBot }) => ({
      id,
      name,
      score,
      ready,
      connected,
      locked,
      hasPrivilege: Boolean(hasPrivilege),
      isYou: id === viewerId,
      isBot: Boolean(isBot),
    })),
    phase: room.phase,
    hand: room.hand,
    round: room.round,
    isPractice: Boolean(room.isPractice),
    board: room.board,
    myHand: room.players.find((p) => p.id === viewerId)?.hand || [],
    actions: room.actions.map(({ playerId, type }) => ({ playerId, type })),
    lastTurn,
    lastResult: room.lastResult,
  }
}

const emitRoom = (io, room) =>
  room.players.forEach((p) => {
    if (!p.isBot) io.to(p.id).emit('room:state', roomState(room, p.id))
  })

const codeFor = () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let code = ''
  for (let i = 0; i < 5; i++) code += chars[randomInt(chars.length)]
  return rooms.has(code) ? codeFor() : code
}

function clearBotTimers(code) {
  const timers = botTimers.get(code)
  if (timers) {
    timers.forEach((t) => clearTimeout(t))
    botTimers.delete(code)
  }
}

function scheduleBotActions(io, room) {
  clearBotTimers(room.code)
  if (room.phase !== 'playing') return

  const pendingBots = room.players.filter(
    (p) => p.isBot && !room.actions.some((a) => a.playerId === p.id),
  )
  if (pendingBots.length === 0) return

  const timers = []
  pendingBots.forEach((bot, idx) => {
    const delay = 450 + idx * 240 + randomInt(320)
    const timer = setTimeout(() => {
      const liveRoom = rooms.get(room.code)
      if (!liveRoom || liveRoom.phase !== 'playing') return
      const liveBot = liveRoom.players.find((p) => p.id === bot.id)
      if (!liveBot || liveRoom.actions.some((a) => a.playerId === bot.id)) return

      const decision = chooseBotAction(liveBot.hand, liveRoom.board, liveBot.locked, liveRoom.round)
      liveRoom.actions.push({
        playerId: liveBot.id,
        type: decision.type,
        cardIndex: decision.cardIndex,
      })

      const turned = resolveTurn(liveRoom)
      emitRoom(io, liveRoom)
      if (turned && liveRoom.phase === 'playing') {
        scheduleBotActions(io, liveRoom)
      }
    }, delay)
    timers.push(timer)
  })
  botTimers.set(room.code, timers)
}

function drawFromDeck(room) {
  if (room.deck.length === 0 && room.discardPile?.length > 0) {
    room.deck = [...room.discardPile]
    room.discardPile = []
    for (let i = room.deck.length - 1; i > 0; i--) {
      const j = randomInt(i + 1)
      ;[room.deck[i], room.deck[j]] = [room.deck[j], room.deck[i]]
    }
  }
  return room.deck.pop()
}

function dealHand(room) {
  room.status = 'playing'
  room.phase = 'playing'
  room.round = 1
  room.deck = freshDeck()
  room.discardPile = []
  room.board = []
  room.actions = []
  room.lastTurn = null
  room.lastResult = null
  const winnersSet = room.prevWinnerIds || new Set()
  room.players.forEach((p) => {
    p.hand = [drawFromDeck(room), drawFromDeck(room), drawFromDeck(room)]
    p.locked = false
    p.hasPrivilege = winnersSet.has(p.id)
  })
}

function resolveTurn(room) {
  if (room.actions.length < room.players.length || room.players.length === 0) return false

  const actionByPlayer = new Map(room.actions.map((a) => [a.playerId, a]))
  const passers = room.players
    .map((player) => ({ player, action: actionByPlayer.get(player.id) }))
    .filter(({ action }) => action?.type === 'pass')

  const passByPlayer = new Map()
  const passedPlayerIds = passers.map(({ player }) => player.id)
  const heldPlayerIds = room.actions.filter((a) => a.type === 'hold').map((a) => a.playerId)
  let soloDrawPlayerId = null

  if (passers.length === 1) {
    // Only one player wants to exchange: discard chosen card and draw top card of the deck
    const { player, action } = passers[0]
    const discarded = player.hand[action.cardIndex]
    const idx = player.hand.findIndex((c) => c.id === discarded.id)
    if (idx !== -1) player.hand.splice(idx, 1)
    room.discardPile.push(discarded)
    const drawn = drawFromDeck(room)
    if (drawn) player.hand.push(drawn)
    soloDrawPlayerId = player.id
    passByPlayer.set(player.id, {
      passedCard: discarded,
      receivedCard: drawn || discarded,
      fromDeck: true,
      fromPlayerId: 'deck',
      fromPlayerName: 'Mazzo',
      toPlayerId: 'deck',
      toPlayerName: 'Scarti',
    })
  } else if (passers.length > 1) {
    const sent = passers.map(({ player, action }) => ({
      player,
      card: player.hand[action.cardIndex],
    }))
    sent.forEach(({ player, card }) => {
      const idx = player.hand.findIndex((c) => c.id === card.id)
      if (idx !== -1) player.hand.splice(idx, 1)
    })
    sent.forEach(({ player: sender, card: sentCard }, i) => {
      const recipient = sent[(i + 1) % sent.length].player
      const receivedFromEntry = sent[(i - 1 + sent.length) % sent.length]
      recipient.hand.push(sentCard)
      passByPlayer.set(sender.id, {
        passedCard: sentCard,
        receivedCard: receivedFromEntry.card,
        fromDeck: false,
        fromPlayerId: receivedFromEntry.player.id,
        fromPlayerName: receivedFromEntry.player.name,
        toPlayerId: recipient.id,
        toPlayerName: recipient.name,
      })
    })
  }

  // Only non-privileged players get locked when holding; previous hand winners stay free to change their mind
  room.actions
    .filter((a) => a.type === 'hold')
    .forEach((a) => {
      const p = room.players.find((pl) => pl.id === a.playerId)
      if (p && !p.hasPrivilege) p.locked = true
    })

  // Reveal board cards on turns 1, 2, 3; Turn 4 happens with all 3 board cards visible, then showdown
  let boardCard = null
  const isFinalTurnAfterThirdBoardCard = room.board.length >= 3
  if (!isFinalTurnAfterThirdBoardCard) {
    boardCard = drawFromDeck(room)
    room.board.push(boardCard)
    room.round += 1
  }

  room.actions = []
  room.turnSeq = (room.turnSeq || 0) + 1
  room.lastTurn = {
    seq: room.turnSeq,
    passedPlayerIds,
    heldPlayerIds,
    soloDrawPlayerId,
    boardCard,
    passByPlayer,
  }

  if (isFinalTurnAfterThirdBoardCard) {
    room.phase = 'showdown'
    room.status = 'finished'
    room.lastResult = settle(room)
  }

  return true
}

function settle(room) {
  const evaluated = room.players.map((p) => ({
    id: p.id,
    name: p.name,
    hand: p.hand,
    ...rankHand([...p.hand, ...room.board]),
  }))

  // Strict single winner: break any same-value combination using suit power (denara > spade > coppe > bastoni)
  const ranked = [...evaluated].sort(compareShowdownResults)
  const winner = ranked[0]
  const best = winner.value
  const winners = winner ? [winner] : []

  winners.forEach((w) => {
    const p = room.players.find((x) => x.id === w.id)
    if (p) p.score += best
  })
  room.prevWinnerIds = new Set(winners.map((w) => w.id))
  room.lastResult = {
    winners: winners.map((w) => {
      const p = room.players.find((x) => x.id === w.id)
      return { id: w.id, name: w.name, score: p?.score || 0, points: best, title: w.title }
    }),
    results: evaluated.map(({ id, name, hand, title, value }) => ({ id, name, hand, title, value })),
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
      maxPlayers: Math.min(10, Math.max(4, Number(maxPlayers) || 4)),
      isPrivate: Boolean(isPrivate),
      isPractice: false,
      status: 'waiting',
      phase: 'lobby',
      hand: 0,
      round: 0,
      turnSeq: 0,
      deck: [],
      discardPile: [],
      board: [],
      actions: [],
      prevWinnerIds: new Set(),
      players: [
        {
          id: socket.id,
          playerToken: token,
          name: (playerName || 'Giocatore').trim().slice(0, 18) || 'Giocatore',
          score: 0,
          ready: true,
          connected: true,
          locked: false,
          hasPrivilege: false,
          hand: [],
        },
      ],
      lastTurn: null,
      lastResult: null,
    }
    rooms.set(code, room)
    socket.join(code)
    reply({ ok: true, code })
    emitRoom(io, room)
    io.emit('rooms:list', getPublicRooms())
  })

  socket.on('room:practice', ({ playerName, playerToken }, reply = () => {}) => {
    const code = codeFor()
    const token =
      typeof playerToken === 'string' && playerToken.length >= 16 && playerToken.length <= 128
        ? playerToken
        : socket.id

    const room = {
      code,
      name: 'Allenamento vs 4 Bot',
      maxPlayers: 5,
      isPrivate: true,
      isPractice: true,
      status: 'playing',
      phase: 'playing',
      hand: 1,
      round: 1,
      turnSeq: 0,
      deck: [],
      board: [],
      actions: [],
      prevWinnerIds: new Set(),
      players: [
        {
          id: socket.id,
          playerToken: token,
          name: (playerName || 'Giocatore').trim().slice(0, 18) || 'Giocatore',
          score: 0,
          ready: true,
          connected: true,
          locked: false,
          hasPrivilege: false,
          hand: [],
        },
      ],
      lastTurn: null,
      lastResult: null,
    }
    room.players.push(...createBotsForRoom(room, 4))

    dealHand(room)
    rooms.set(code, room)
    socket.join(code)
    reply({ ok: true, code })
    emitRoom(io, room)
    scheduleBotActions(io, room)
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

    if (room.isPractice) return reply({ ok: false, error: 'Questo è un tavolo di allenamento privato.' })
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
      hasPrivilege: false,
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

    const hasHumans = room.players.some((p) => !p.isBot)
    if (!room.players.length || !hasHumans) {
      clearBotTimers(room.code)
      rooms.delete(code)
    } else {
      if (room.phase === 'playing' && room.players.length < 4) {
        clearBotTimers(room.code)
        room.phase = 'lobby'
        room.status = 'waiting'
        room.round = 0
        room.board = []
        room.actions = []
        room.lastTurn = null
        room.lastResult = null
        room.prevWinnerIds = new Set()
        room.players.forEach((p) => {
          p.hand = []
          p.locked = false
          p.hasPrivilege = false
        })
      } else if (room.phase === 'playing') {
        const turned = resolveTurn(room)
        if (turned && room.phase === 'playing') scheduleBotActions(io, room)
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
    const missing = Math.max(0, room.maxPlayers - room.players.length)
    if (missing > 0) {
      room.players.push(...createBotsForRoom(room, missing))
    }
    if (room.players.length < 4) {
      return reply({ ok: false, error: 'Servono almeno 4 giocatori per iniziare.' })
    }
    room.hand = 1
    room.prevWinnerIds = new Set()
    dealHand(room)
    emitRoom(io, room)
    io.emit('rooms:list', getPublicRooms())
    scheduleBotActions(io, room)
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
    scheduleBotActions(io, room)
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
    room.prevWinnerIds = new Set()
    dealHand(room)
    emitRoom(io, room)
    scheduleBotActions(io, room)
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
    const turned = resolveTurn(room)
    emitRoom(io, room)
    if (turned && room.phase === 'playing') {
      scheduleBotActions(io, room)
    }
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
