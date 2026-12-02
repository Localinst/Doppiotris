import { createServer } from 'node:http'
import next from 'next'
import { Server } from 'socket.io'
import { randomInt } from 'node:crypto'

const dev = process.env.NODE_ENV !== 'production'
const hostname = '0.0.0.0'
const port = Number(process.env.PORT || 3000)
const app = next({ dev, hostname, port })
const handle = app.getRequestHandler()
const rooms = new Map()
const suits = ['denara', 'spade', 'coppe', 'bastoni']
const ranks = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10']
const freshDeck = () => {
  const deck = suits.flatMap((suit) => ranks.map((rank) => ({ id: `${suit}-${rank}`, suit, rank })))
  for (let i = deck.length - 1; i > 0; i--) {
    const j = randomInt(i + 1)
    ;[deck[i], deck[j]] = [deck[j], deck[i]]
  }
  return deck
}
const publicRoom = (room) => ({ code: room.code, name: room.name, players: room.players.length, maxPlayers: room.maxPlayers, status: room.status, host: room.players[0]?.name })
const roomState = (room, viewerId) => ({
  ...publicRoom(room), players: room.players.map(({ id, name, score, ready, connected, locked }) => ({ id, name, score, ready, connected, locked, isYou: id === viewerId })),
  phase: room.phase, round: room.round, board: room.board, myHand: room.players.find((p) => p.id === viewerId)?.hand || [],
  actions: room.actions.map(({ playerId, type }) => ({ playerId, type })), lastResult: room.lastResult,
})
const emitRoom = (io, room) => room.players.forEach((p) => io.to(p.id).emit('room:state', roomState(room, p.id)))
const codeFor = () => Math.random().toString(36).slice(2, 7).toUpperCase()

await app.prepare()
const httpServer = createServer((req, res) => handle(req, res))
const io = new Server(httpServer, { cors: { origin: process.env.CLIENT_ORIGIN?.split(',') || true } })
io.on('connection', (socket) => {
  socket.emit('rooms:list', [...rooms.values()].filter((r) => !r.isPrivate && r.status === 'waiting').map(publicRoom))
  socket.on('rooms:list:request', () => socket.emit('rooms:list', [...rooms.values()].filter((r) => !r.isPrivate && r.status === 'waiting').map(publicRoom)))
  socket.on('room:create', ({ name, playerName, playerToken, maxPlayers, isPrivate }, reply = () => {}) => {
    const code = codeFor()
    const token = typeof playerToken === 'string' && playerToken.length >= 16 && playerToken.length <= 128 ? playerToken : socket.id
    const room = { code, name: (name || 'Tavolo napoletano').slice(0, 32), maxPlayers: Math.min(6, Math.max(2, Number(maxPlayers) || 4)), isPrivate: Boolean(isPrivate), status: 'waiting', phase: 'lobby', round: 0, deck: [], board: [], actions: [], players: [{ id: socket.id, playerToken: token, name: (playerName || 'Giocatore').slice(0, 18), score: 0, ready: true, connected: true, locked: false, hand: [] }], lastResult: null }
    rooms.set(code, room); socket.join(code); reply({ ok: true, code }); emitRoom(io, room); io.emit('rooms:list', [...rooms.values()].filter((r) => !r.isPrivate && r.status === 'waiting').map(publicRoom))
  })
  socket.on('room:join', ({ code, playerName, playerToken }, reply = () => {}) => {
    const room = rooms.get(String(code || '').toUpperCase())
    const token = typeof playerToken === 'string' && playerToken.length >= 16 && playerToken.length <= 128 ? playerToken : socket.id
    if (!room) return reply({ ok: false, error: 'Tavolo non disponibile.' })
    const existingPlayer = room.players.find((player) => player.playerToken === token)
    if (existingPlayer) {
      const previousId = existingPlayer.id
      existingPlayer.id = socket.id; existingPlayer.name = (playerName || existingPlayer.name).slice(0, 18); existingPlayer.connected = true
      room.actions.forEach((action) => { if (action.playerId === previousId) action.playerId = socket.id })
      socket.join(room.code); reply({ ok: true, code: room.code }); emitRoom(io, room); io.emit('rooms:list', [...rooms.values()].filter((r) => !r.isPrivate && r.status === 'waiting').map(publicRoom)); return
    }
    if (room.status !== 'waiting' || room.players.length >= room.maxPlayers) return reply({ ok: false, error: 'Tavolo non disponibile.' })
    const player = { id: socket.id, playerToken: token, name: (playerName || 'Giocatore').slice(0, 18), score: 0, ready: true, connected: true, locked: false, hand: [] }
    room.players.push(player); socket.join(room.code); reply({ ok: true, code: room.code }); emitRoom(io, room); io.emit('rooms:list', [...rooms.values()].filter((r) => !r.isPrivate && r.status === 'waiting').map(publicRoom))
  })
  socket.on('room:resume', ({ code, playerToken }, reply = () => {}) => {
    const room = rooms.get(String(code || '').toUpperCase())
    const player = room?.players.find((entry) => entry.playerToken === playerToken)
    if (!room || !player) return reply({ ok: false, error: 'La sessione del tavolo non è più disponibile.' })
    const previousId = player.id
    player.id = socket.id; player.connected = true
    room.actions.forEach((action) => { if (action.playerId === previousId) action.playerId = socket.id })
    socket.join(room.code); reply({ ok: true, code: room.code }); emitRoom(io, room); io.emit('rooms:list', [...rooms.values()].filter((r) => !r.isPrivate && r.status === 'waiting').map(publicRoom))
  })
  socket.on('room:leave', ({ code }) => {
    const room = rooms.get(code)
    if (!room) return
    room.players = room.players.filter((player) => player.id !== socket.id)
    socket.leave(code)
    if (!room.players.length) rooms.delete(code)
    else {
      emitRoom(io, room)
      io.emit('rooms:list', [...rooms.values()].filter((r) => !r.isPrivate && r.status === 'waiting').map(publicRoom))
    }
  })
  socket.on('room:start', ({ code }, reply = () => {}) => {
    const room = rooms.get(code); if (!room || room.players[0]?.id !== socket.id) return reply({ ok: false, error: 'Solo chi ha creato il tavolo può iniziare.' })
    if (room.players.length < 2) return reply({ ok: false, error: 'Servono almeno 2 giocatori.' })
    room.status = 'playing'; room.phase = 'playing'; room.round = 1; room.deck = freshDeck(); room.board = []; room.actions = []; room.players.forEach((p) => { p.hand = [room.deck.pop(), room.deck.pop(), room.deck.pop()]; p.locked = false }); emitRoom(io, room); reply({ ok: true })
  })
  socket.on('room:next-hand', ({ code }, reply = () => {}) => {
    const room = rooms.get(code)
    if (!room || room.phase !== 'showdown' || room.players[0]?.id !== socket.id) return reply({ ok: false, error: 'Solo chi ha creato il tavolo può distribuire.' })
    room.status = 'playing'; room.phase = 'playing'; room.round = 1; room.deck = freshDeck(); room.board = []; room.actions = []; room.lastResult = null
    room.players.forEach((p) => { p.hand = [room.deck.pop(), room.deck.pop(), room.deck.pop()]; p.locked = false })
    emitRoom(io, room); reply({ ok: true })
  })
  socket.on('game:action', ({ code, type, cardIndex }, reply = () => {}) => {
    const room = rooms.get(code); const player = room?.players.find((p) => p.id === socket.id)
    if (!room || room.phase !== 'playing' || !player || room.actions.some((a) => a.playerId === socket.id)) return reply({ ok: false, error: 'Azione non disponibile.' })
    if (!['hold', 'pass'].includes(type) || (type === 'pass' && player.locked)) return reply({ ok: false, error: 'Scelta non valida.' })
    if (type === 'pass' && (!Number.isInteger(cardIndex) || cardIndex < 0 || cardIndex > 2)) return reply({ ok: false, error: 'Seleziona una carta.' })
    room.actions.push({ playerId: socket.id, type, cardIndex })
    if (room.actions.length === room.players.length) {
      const passers = room.actions.filter((a) => a.type === 'pass')
      const sent = passers.map((a) => ({ player: room.players.find((p) => p.id === a.playerId), card: room.players.find((p) => p.id === a.playerId).hand[a.cardIndex] }))
      sent.forEach(({ player: p, card }) => { p.hand.splice(p.hand.findIndex((c) => c.id === card.id), 1) })
      sent.forEach(({ player: p }, i) => { const recipient = sent[(i + 1) % sent.length].player; recipient.hand.push(sent[i].card) })
      room.actions.filter((a) => a.type === 'hold').forEach((a) => { const p = room.players.find((pl) => pl.id === a.playerId); p.locked = true })
      room.board.push(room.deck.pop())
      room.actions = []
      if (room.board.length === 3) { room.phase = 'showdown'; room.status = 'finished'; room.lastResult = settle(room); }
    }
    emitRoom(io, room); reply({ ok: true })
  })
  socket.on('disconnect', () => { for (const room of rooms.values()) { const p = room.players.find((pl) => pl.id === socket.id); if (p) { p.connected = false; emitRoom(io, room) } } })
})

function settle(room) {
  const results = room.players.map((p) => ({ id: p.id, name: p.name, hand: p.hand, ...rankHand([...p.hand, ...room.board]) }))
  const best = Math.max(...results.map((r) => r.value)); const winners = results.filter((r) => r.value === best)
  winners.forEach((w) => { const p = room.players.find((x) => x.id === w.id); p.score += best })
  room.lastResult = { winners: winners.map((w) => ({ id: w.id, name: w.name, score: w.score, points: best, title: w.title })), results }
  if (room.players.some((p) => p.score >= 25)) room.phase = 'complete'
  return room.lastResult
}
function rankHand(cards) {
  const groups = Object.values(cards.reduce((a, c) => ((a[c.rank] ||= []).push(c), a), {})).map((g) => g.length).sort((a,b) => b-a)
  const suitGroups = suits.map((s) => cards.filter((c) => c.suit === s))
  const straight = (list, n) => { const vals = [...new Set(list.map((c) => ranks.indexOf(c.rank)))].sort((a,b)=>a-b); return vals.some((v,i)=>i+n<=vals.length && vals.slice(i,i+n).every((x,j)=>x===v+j)) }
  const royal = suits.some((s) => { const set = new Set(cards.filter((c)=>c.suit===s).map((c)=>c.rank)); return ['A','10','9','8'].every((r)=>set.has(r)) })
  let value=0,title='Carta alta'
  const set=(v,t)=>{value=v;title=t}
  if (groups[0] >= 6) set(25,'Doppio tris')
  else if (royal) set(20,'Scala reale')
  else if (groups[0] === 4) set(16,'Poker')
  else if (suitGroups.some(g=>g.length>=4)&&straight(cards,4)&&suits.some(s=>straight(cards.filter(c=>c.suit===s),4))) set(13,'Scala colore')
  else if (suitGroups.some(g=>g.some(c=>c.rank==='8')&&g.some(c=>c.rank==='9')&&g.some(c=>c.rank==='10'))) set(10,'Figure colore')
  else if (groups[0] >= 3 && groups[1] >= 3) set(25,'Doppio tris')
  else if (groups[0] >= 3 && groups[1] >= 2) set(8,'Full')
  else if (groups[0] >= 3) set(6,'Tris')
  else if (suitGroups.some(g=>g.length>=4)) set(5,'Colore')
  else if (straight(cards,4)) set(4,'Scala')
  else if (groups[0] >= 2 && groups[1] >= 2) set(2,'Doppia coppia')
  else if (groups[0] >= 2) set(1,'Coppia')
  return { value, title }
}
httpServer.listen(port, hostname, () => console.log(`> Server pronto su http://${hostname}:${port}`))
