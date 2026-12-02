'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { io, type Socket } from 'socket.io-client'
import { ArrowLeft, ArrowRight, Crown, Eye, LockKeyhole, Plus, RefreshCw, Send, Spade, Users, Wifi, X } from 'lucide-react'

type Card = { id: string; suit: string; rank: string }
type Player = { id: string; name: string; score: number; ready: boolean; connected: boolean; locked: boolean; isYou: boolean }
type Room = { code: string; name: string; players: Player[]; maxPlayers: number; status: string; phase: string; round: number; board: Card[]; myHand: Card[]; actions: { playerId: string; type: string }[]; lastResult: { winners: { id: string; name: string; score: number; points: number; title: string }[]; results: { id: string; name: string; title: string; value: number }[] } | null }
type PublicRoom = { code: string; name: string; players: number; maxPlayers: number; status: string; host: string }

const suitNames: Record<string, string> = { denara: 'Denari', spade: 'Spade', coppe: 'Coppe', bastoni: 'Bastoni' }
const roomSessionKey = 'doppio-tris-session'
type StoredRoomSession = { code?: string; playerToken: string; playerName: string }

function readRoomSession(): StoredRoomSession | null {
  try {
    const value = JSON.parse(window.sessionStorage.getItem(roomSessionKey) || 'null') as Partial<StoredRoomSession> | null
    if (!value || typeof value.playerToken !== 'string' || value.playerToken.length < 16 || value.playerToken.length > 128) return null
    return { code: typeof value.code === 'string' ? value.code : undefined, playerToken: value.playerToken, playerName: typeof value.playerName === 'string' ? value.playerName : '' }
  } catch {
    return null
  }
}

function SuitMark({ suit }: { suit: string }) {
  const common = { fill: 'none', stroke: 'currentColor', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, strokeWidth: 1.8 }
  return <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" className={`suit-mark suit-${suit}`}>
    {suit === 'denara' && <><circle cx="12" cy="12" r="8.5" {...common}/><circle cx="12" cy="12" r="4.5" {...common}/></>}
    {suit === 'spade' && <><path d="m5 19 14-14M8 5l11 14M4 16l4 3 1-4M15 5l1-4 3 3M20 16l-4 3-1-4M9 5 8 1 5 4" {...common}/></>}
    {suit === 'coppe' && <><path d="M5 5h14l-2 8a5 5 0 0 1-10 0L5 5ZM12 18v3m-4 0h8" {...common}/></>}
    {suit === 'bastoni' && <><path d="m6 19 12-14M5 6l13 13M4 16l4 3 1-4M16 5l2-1-1 3M20 16l-4 3-1-4M5 4l3 1-3 3" {...common}/></>}
  </svg>
}
const rules = [['Doppio tris', '25'], ['Scala reale A · 10 · 9 · 8', '20'], ['Poker', '16'], ['Scala colore', '13'], ['Figure colore 8 · 9 · 10', '10'], ['Full', '8'], ['Tris', '6'], ['Colore · 4 carte', '5'], ['Scala · 4 carte', '4'], ['Doppia coppia', '2'], ['Coppia', '1']]

function PlayingCard({ card, back = false, selected = false, onClick, small = false }: { card?: Card; back?: boolean; selected?: boolean; onClick?: () => void; small?: boolean }) {
  if (back || !card) return <div className={`playing-card card-back ${small ? 'card-small' : ''}`} aria-label="Carta napoletana coperta"><span>DOPPIO TRIS</span><b>DT</b></div>
  const red = card.suit === 'denara' || card.suit === 'coppe'
  return <button type="button" onClick={onClick} aria-label={`${card.rank} di ${suitNames[card.suit]}`} aria-pressed={selected} className={`playing-card ${red ? 'card-red' : 'card-black'} ${selected ? 'card-selected' : ''} ${small ? 'card-small' : ''} ${onClick ? 'card-button' : ''}`}><span className="card-rank">{card.rank}</span><span className="card-suit"><SuitMark suit={card.suit}/></span><span className="card-corner">{card.rank}<br/><SuitMark suit={card.suit}/></span></button>
}

export default function Home() {
  const [socket, setSocket] = useState<Socket | null>(null)
  const [connected, setConnected] = useState(false)
  const [playerName, setPlayerName] = useState('')
  const [room, setRoom] = useState<Room | null>(null)
  const [publicRooms, setPublicRooms] = useState<PublicRoom[]>([])
  const [modal, setModal] = useState<'create' | 'join' | null>(null)
  const [roomName, setRoomName] = useState('Tavolo napoletano')
  const [maxPlayers, setMaxPlayers] = useState(4)
  const [isPrivate, setIsPrivate] = useState(false)
  const [joinCode, setJoinCode] = useState('')
  const [selected, setSelected] = useState<number | null>(null)
  const [notice, setNotice] = useState('')
  const playerTokenRef = useRef('')

  useEffect(() => {
    const savedName = window.sessionStorage.getItem('napoli-name') || ''
    const savedSession = readRoomSession()
    const playerToken = savedSession?.playerToken || window.crypto.randomUUID()
    playerTokenRef.current = playerToken
    setPlayerName(savedName || savedSession?.playerName || '')
    window.sessionStorage.setItem(roomSessionKey, JSON.stringify({ ...savedSession, playerToken, playerName: savedName || savedSession?.playerName || '' }))

    const socketUrl = ['localhost', '127.0.0.1'].includes(window.location.hostname)
      ? window.location.origin
      : process.env.NEXT_PUBLIC_SOCKET_URL || 'https://doppiotris.onrender.com'
    const client = io(socketUrl, { autoConnect: true, reconnection: true })
    setSocket(client)
    client.on('connect', () => {
      setConnected(true)
      const session = readRoomSession()
      if (session?.code) {
        client.emit('room:resume', { code: session.code, playerToken: session.playerToken }, (result: { ok: boolean; error?: string }) => {
          if (!result.ok) {
            window.sessionStorage.removeItem(roomSessionKey)
            setRoom(null)
            setNotice(result.error || 'La sessione del tavolo non è più disponibile.')
          }
        })
      }
    })
    client.on('disconnect', () => setConnected(false))
    client.on('rooms:list', setPublicRooms)
    client.on('room:state', (state: Room) => {
      setRoom(state)
      setSelected(null)
      const session = readRoomSession()
      window.sessionStorage.setItem(roomSessionKey, JSON.stringify({ code: state.code, playerToken: playerTokenRef.current, playerName: window.sessionStorage.getItem('napoli-name') || session?.playerName || '' }))
    })
    return () => { client.disconnect() }
  }, [])

  const saveRoomSession = (code: string) => {
    if (!playerTokenRef.current) return
    window.sessionStorage.setItem(roomSessionKey, JSON.stringify({ code, playerToken: playerTokenRef.current, playerName: playerName.trim() }))
  }
  const leaveRoom = () => {
    if (room) socket?.emit('room:leave', { code: room.code })
    window.sessionStorage.removeItem(roomSessionKey)
    setRoom(null)
    setNotice('')
  }
  const setName = (value: string) => {
    setPlayerName(value)
    window.sessionStorage.setItem('napoli-name', value)
    const session = readRoomSession()
    window.sessionStorage.setItem(roomSessionKey, JSON.stringify({ ...session, playerToken: playerTokenRef.current, playerName: value }))
  }
  const request = useCallback((event: string, data: Record<string, unknown>) => new Promise<{ ok: boolean; code?: string; error?: string }>((resolve) => {
    if (!socket?.connected) return resolve({ ok: false, error: 'Connessione al server non disponibile.' })
    socket.emit(event, data, resolve)
  }), [socket])
  const enterRoom = async (code: string) => {
    if (!playerName.trim()) { setNotice('Inserisci il tuo nome prima di entrare.'); return }
    const result = await request('room:join', { code, playerName: playerName.trim(), playerToken: playerTokenRef.current })
    if (!result.ok) setNotice(result.error || 'Impossibile entrare nel tavolo.')
    else { if (result.code) saveRoomSession(result.code); setModal(null); setNotice('') }
  }
  const createRoom = async () => {
    if (!playerName.trim()) { setNotice('Inserisci il tuo nome prima di creare un tavolo.'); return }
    const result = await request('room:create', { name: roomName, playerName: playerName.trim(), playerToken: playerTokenRef.current, maxPlayers, isPrivate })
    if (!result.ok) setNotice(result.error || 'Impossibile creare un tavolo.')
    else { if (result.code) saveRoomSession(result.code); setModal(null); setNotice('') }
  }
  const startGame = async () => { const result = await request('room:start', { code: room?.code }); if (!result.ok) setNotice(result.error || '') }
  const act = async (type: 'hold' | 'pass') => {
    const result = await request('game:action', { code: room?.code, type, cardIndex: selected })
    if (!result.ok) setNotice(result.error || 'Scelta non valida.')
    else { setNotice(type === 'hold' ? 'Hai deciso di restare: non passerai più carte in questa mano.' : 'Carta passata. Aspetta gli altri giocatori…') }
  }
  const you = room?.players.find((p) => p.isYou)
  const waitingCount = room?.players.filter((p) => !room.actions.some((a) => a.playerId === p.id)).length || 0
  const myAction = room?.actions.find((a) => room.players.find((p) => p.isYou)?.id === a.playerId)
  const canPlay = room?.phase === 'playing' && !myAction
  const leaderboard = useMemo(() => [...(room?.players || [])].sort((a, b) => b.score - a.score), [room?.players])

  return <main className="app-shell">
    <header className="topbar"><a className="brand" href="#home" onClick={(e) => { e.preventDefault(); leaveRoom() }}><span className="brand-mark">DT</span><span><strong>DOPPIO TRIS</strong><small>IL GIOCO NAPOLETANO</small></span></a><div className="topbar-right"><div className={`connection ${connected ? 'is-online' : ''}`}><span className="status-dot"/>{connected ? 'Server connesso' : 'Connessione al server…'}</div><button className="avatar-button" onClick={() => { const n = window.prompt('Come ti chiami?', playerName); if (n !== null) setName(n.trim().slice(0, 18)) }} aria-label="Cambia nome giocatore">{playerName ? playerName.slice(0, 1).toUpperCase() : 'G'}</button></div></header>
    {!room ? <section className="lobby" id="home"><div className="lobby-intro"><div className="eyebrow"><span/> UN CLASSICO, A MODO NOSTRO</div><h1>La fortuna gira.<br/><em>Tu fai il gioco.</em></h1><p>Carte napoletane, una mano alla volta. Scambia, rischia, resta. Il primo a 25 punti porta a casa la partita.</p><div className="intro-meta"><span><Users size={15}/> 2–6 giocatori</span><span><Spade size={15}/> Mazzo da 40 carte</span><span><Wifi size={15}/> In tempo reale</span></div></div>
      <div className="lobby-grid"><section className="panel create-panel"><div className="section-heading"><div><span className="section-kicker">IL TUO PROSSIMO TAVOLO</span><h2>Si comincia?</h2></div><div className="mini-cards"><PlayingCard card={{id:'c',suit:'coppe',rank:'7'}} small/><PlayingCard card={{id:'s',suit:'spade',rank:'A'}} small/></div></div><label className="field-label" htmlFor="playerName">IL TUO NOME</label><input id="playerName" className="text-field" value={playerName} onChange={(e) => setName(e.target.value.slice(0,18))} maxLength={18} placeholder="Come ti chiamano al tavolo?"/><div className="create-actions"><button className="button button-primary" onClick={() => { setModal('create'); setNotice('') }} disabled={!connected}><Plus size={17}/> Crea un tavolo</button><button className="button button-secondary" onClick={() => { setModal('join'); setNotice('') }}><ArrowRight size={16}/> Entra con codice</button></div><div className="private-note"><LockKeyhole size={14}/> Crea un tavolo privato e invita chi vuoi con un codice.</div>{notice && !room && <p className="notice" role="status">{notice}</p>}</section>
      <section className="panel public-panel"><div className="section-heading"><div><span className="section-kicker">TROVA COMPAGNIA</span><h2>Tavoli pubblici</h2></div><button className="icon-button" title="Aggiorna tavoli" onClick={() => socket?.emit('rooms:list:request')}><RefreshCw size={16}/></button></div>{publicRooms.length ? <div className="room-list">{publicRooms.map((r) => <div className="room-row" key={r.code}><div className="room-avatar">{r.name.slice(0,1).toUpperCase()}</div><div className="room-info"><strong>{r.name}</strong><small>di {r.host} · {r.code}</small></div><span className="player-count"><Users size={14}/>{r.players}/{r.maxPlayers}</span><button className="join-button" onClick={() => enterRoom(r.code)} disabled={r.players >= r.maxPlayers}>Entra <ArrowRight size={14}/></button></div>)}</div> : <div className="empty-rooms"><div className="empty-icon"><Spade size={19}/></div><strong>Il tavolo è ancora vuoto</strong><span>Crea una partita pubblica e aspetta gli altri.</span><button className="text-link" onClick={() => { setIsPrivate(false); setModal('create') }}>Apri il primo tavolo <ArrowRight size={14}/></button></div>}</section></div>
      <section className="rules-section"><div className="rules-title"><span className="section-kicker">IL PUNTEGGIO</span><h3>Le combinazioni</h3><p>Le tue 3 carte, più le 3 sul banco. Si conta solo la combinazione migliore.</p></div><div className="rules-table">{rules.map(([label, points]) => <div className="rule-row" key={label}><span>{label}</span><b>+{points}</b></div>)}</div></section><footer className="lobby-footer">FATTO PER GIOCARE INSIEME <span>·</span> CARTE NAPOLETANE, CUORE LEGGERO</footer></section> : <section className="game-layout">
      <div className="game-topline"><button className="back-link" onClick={leaveRoom}><ArrowLeft size={16}/> Esci dal tavolo</button><div className="table-code">{room.name} <span>·</span> CODICE <b>{room.code}</b></div><div className="target-score">PRIMO A <b>25</b></div></div>
      <div className="game-grid"><section className="felt-table"><div className="table-ornament"><span>DOPPIO TRIS</span><i>·</i></div><div className="seats-ring">{room.players.map((p, i) => <div className={`seat seat-${i} ${p.isYou ? 'seat-you' : ''}`} key={p.id}><div className="seat-avatar">{p.name.slice(0,1).toUpperCase()}{p.isYou && <span className="you-mark">TU</span>}</div><div className="seat-name">{p.name}{!p.connected && <small className="offline"> · offline</small>}</div><div className="seat-score">{p.score}<small> PT</small></div>{room.phase === 'playing' && <div className="opponent-cards">{p.isYou ? null : <><PlayingCard back small/><PlayingCard back small/><PlayingCard back small/></>}</div>}{room.actions.some((a)=>a.playerId===p.id) && <span className="seat-status">{room.actions.find(a=>a.playerId===p.id)?.type==='pass'?'HA SCELTO':'RESTA'}</span>}</div>)}</div>
        <div className="center-table"><div className="board-label">{room.phase === 'lobby' ? 'IL TAVOLO TI ASPETTA' : room.phase === 'complete' ? 'PARTITA CONCLUSA' : `CARTE SUL BANCO · ${room.board.length}/3`}</div><div className="board-cards">{[0,1,2].map((i) => room.board[i] ? <PlayingCard key={i} card={room.board[i]} small/> : <div key={i} className="board-slot">{i + 1}</div>)}</div>{room.phase === 'lobby' ? <div className="table-message">In attesa che il tavolo si riempia</div> : room.phase === 'playing' ? <div className="table-message">{myAction ? 'Scelta registrata · in attesa degli altri' : `Turno ${room.round} · scegli cosa fare`}</div> : <div className="table-message">{room.phase === 'complete' ? 'Qualcuno ha raggiunto 25 punti!' : 'Mano terminata'}</div>}</div>
        {room.phase === 'lobby' && room.players[0]?.isYou && <button className="start-button" onClick={startGame} disabled={room.players.length < 2}>Distribuisci le carte <ArrowRight size={16}/></button>}
        {room.phase === 'playing' && <div className="hand-area"><div className="hand-caption"><span>LE TUE CARTE</span><small>{you?.locked ? 'Hai scelto di restare per questa mano' : 'Seleziona una carta da passare'}</small></div><div className="hand-cards">{room.myHand.map((card, i) => <PlayingCard key={card.id} card={card} selected={selected === i} onClick={() => canPlay && !you?.locked && setSelected(selected === i ? null : i)}/>)}</div><div className="action-row"><button className="button button-secondary" onClick={() => act('hold')} disabled={!canPlay}><LockKeyhole size={15}/> Resto con le mie</button><button className="button button-primary" onClick={() => act('pass')} disabled={!canPlay || selected === null || you?.locked}><Send size={15}/> Passo a sinistra</button></div>{myAction && <p className="waiting-note"><span className="pulse-dot"/> Hai scelto. {waitingCount ? `In attesa di ${waitingCount} giocator${waitingCount === 1 ? 'e' : 'i'}…` : 'Si gira la carta…'}</p>}</div>}
        {(room.phase === 'showdown' || room.phase === 'complete') && room.lastResult && <div className="result-banner"><Crown size={18}/><div><b>{room.lastResult.winners.map(w=>w.name).join(' e ')} {room.lastResult.winners.length===1?'vince':'pareggiano'}!</b><span>{room.lastResult.winners[0]?.title} · +{room.lastResult.winners[0]?.points} punti</span></div>{room.phase==='showdown' && room.players[0]?.isYou && <button className="next-hand-button" onClick={()=>request('room:next-hand',{code:room.code})} aria-label="Distribuisci la mano successiva"><ArrowRight size={16}/></button>}</div>}
      </section><aside className="score-panel"><div className="score-head"><div><span className="section-kicker">LA PARTITA</span><h2>Classifica</h2></div><span className="round-pill">{room.phase==='playing'?`MANO ${room.round}`:room.phase==='lobby'?'IN ATTESA':'RISULTATO'}</span></div><div className="score-list">{leaderboard.map((p, i) => <div className={`score-row ${p.isYou?'score-you':''}`} key={p.id}><span className="rank-number">{String(i+1).padStart(2,'0')}</span><span className="score-avatar">{p.name.slice(0,1).toUpperCase()}</span><span className="score-player">{p.name}{p.isYou && <small> TU</small>}</span><div className="score-meter"><i style={{width:`${Math.min(100,p.score/25*100)}%`}}/></div><b className="score-value">{p.score}<small>/25</small></b></div>)}</div><div className="goal-card"><div className="goal-icon"><Crown size={16}/></div><div><b>Il traguardo</b><p>Raggiungi 25 punti per vincere la partita.</p></div></div><div className="rules-mini"><div className="mini-title">PROMEMORIA PUNTI <Eye size={14}/></div>{rules.slice(0,6).map(([label, points])=><div className="mini-rule" key={label}><span>{label}</span><b>{points}</b></div>)}<button className="text-link" onClick={()=>setNotice('Ogni mano assegna i punti della combinazione migliore. Vince chi raggiunge 25 per primo.')}>Tutte le combinazioni <ArrowRight size={13}/></button></div>{room.phase==='lobby' && <div className="invite-card"><LockKeyhole size={15}/><div><b>Invita gli amici</b><p>Condividi il codice del tavolo</p><button className="copy-code" onClick={()=>{void navigator.clipboard?.writeText(room.code);setNotice('Codice copiato negli appunti.')}}>{room.code} <span>COPIA</span></button></div></div>}{notice && <p className="notice" role="status">{notice} <button onClick={()=>setNotice('')} aria-label="Chiudi"><X size={13}/></button></p>}</aside></div>
      {room.phase==='showdown' && <div className="showdown-list"><h3>Combinazioni al tavolo</h3>{room.lastResult?.results.map((r)=><div key={r.id}>{r.name}<b>{r.title} · {r.value} pt</b></div>)}</div>}
    </section>}
    {modal && <div className="modal-backdrop" onMouseDown={(e)=>{if(e.target===e.currentTarget)setModal(null)}}><section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="modal-title"><button className="modal-close" onClick={()=>setModal(null)} aria-label="Chiudi"><X size={18}/></button><span className="section-kicker">DOPPIO TRIS</span><h2 id="modal-title">{modal==='create'?'Crea un tavolo':'Entra in partita'}</h2><p>{modal==='create'?'Scegli come giocare. Invita gli amici oppure lascia il tavolo aperto.':'Inserisci il codice di 5 caratteri che ti ha mandato un amico.'}</p>{modal==='create' ? <><label className="field-label" htmlFor="roomName">NOME DEL TAVOLO</label><input id="roomName" className="text-field" value={roomName} onChange={(e)=>setRoomName(e.target.value.slice(0,32))} maxLength={32}/><label className="field-label" htmlFor="maxPlayers">POSTI AL TAVOLO</label><select id="maxPlayers" className="text-field" value={maxPlayers} onChange={(e)=>setMaxPlayers(Number(e.target.value))}><option value={2}>2 giocatori</option><option value={3}>3 giocatori</option><option value={4}>4 giocatori</option><option value={5}>5 giocatori</option><option value={6}>6 giocatori</option></select><label className="privacy-toggle"><input type="checkbox" checked={isPrivate} onChange={(e)=>setIsPrivate(e.target.checked)}/><span><b>{isPrivate?'Tavolo privato':'Tavolo pubblico'}</b><small>{isPrivate?'Solo con codice, non compare nella lista':'Visibile a tutti nella lista dei tavoli'}</small></span>{isPrivate?<LockKeyhole size={17}/>:<Users size={17}/>}</label><button className="button button-primary modal-submit" onClick={createRoom} disabled={!connected}><Plus size={16}/> Crea tavolo</button></> : <><label className="field-label" htmlFor="joinCode">CODICE TAVOLO</label><input id="joinCode" className="text-field code-input" value={joinCode} onChange={(e)=>setJoinCode(e.target.value.toUpperCase().slice(0,5))} maxLength={5} placeholder="ES. NAP42"/><button className="button button-primary modal-submit" onClick={()=>enterRoom(joinCode)} disabled={joinCode.length<5}><ArrowRight size={16}/> Entra al tavolo</button></>}{notice&&<p className="notice" role="status">{notice}</p>}</section></div>}
  </main>
}
