'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { io, type Socket } from 'socket.io-client'
import { GameTableView } from '@/components/GameTableView'
import { LobbyView } from '@/components/LobbyView'
import { Topbar } from '@/components/Topbar'
import type { PublicRoom, Room } from '@/lib/types'

const ROOM_SESSION_KEY = 'doppio-tris-session'
const NAME_SESSION_KEY = 'napoli-name'

type StoredRoomSession = {
  code?: string
  playerToken: string
  playerName: string
}

function readRoomSession(): StoredRoomSession | null {
  try {
    const value = JSON.parse(window.sessionStorage.getItem(ROOM_SESSION_KEY) || 'null') as Partial<StoredRoomSession> | null
    if (!value || typeof value.playerToken !== 'string' || value.playerToken.length < 16 || value.playerToken.length > 128) {
      return null
    }
    return {
      code: typeof value.code === 'string' ? value.code : undefined,
      playerToken: value.playerToken,
      playerName: typeof value.playerName === 'string' ? value.playerName : '',
    }
  } catch {
    return null
  }
}

export default function Home() {
  const [socket, setSocket] = useState<Socket | null>(null)
  const [connected, setConnected] = useState(false)
  const [playerName, setPlayerName] = useState('')
  const [room, setRoom] = useState<Room | null>(null)
  const [publicRooms, setPublicRooms] = useState<PublicRoom[]>([])
  const [selected, setSelected] = useState<number | null>(null)
  const [notice, setNotice] = useState('')
  const [initialJoinCode, setInitialJoinCode] = useState('')
  const playerTokenRef = useRef('')

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const codeParam = (params.get('code') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5)
    if (codeParam) setInitialJoinCode(codeParam)

    const savedName = window.sessionStorage.getItem(NAME_SESSION_KEY) || ''
    const savedSession = readRoomSession()
    const playerToken = savedSession?.playerToken || window.crypto.randomUUID()
    playerTokenRef.current = playerToken
    const initialName = savedName || savedSession?.playerName || ''
    setPlayerName(initialName)
    window.sessionStorage.setItem(
      ROOM_SESSION_KEY,
      JSON.stringify({ ...savedSession, playerToken, playerName: initialName }),
    )

    const isLocalHost =
      ['localhost', '127.0.0.1'].includes(window.location.hostname) ||
      window.location.hostname.startsWith('192.168.') ||
      window.location.hostname.startsWith('10.') ||
      window.location.hostname.endsWith('.local')
    const socketUrl = isLocalHost
      ? window.location.origin
      : process.env.NEXT_PUBLIC_SOCKET_URL || 'https://doppiotris.onrender.com'

    const client = io(socketUrl, { autoConnect: true, reconnection: true })
    setSocket(client)

    client.on('connect', () => {
      setConnected(true)
      const session = readRoomSession()
      if (session?.code) {
        client.emit(
          'room:resume',
          { code: session.code, playerToken: session.playerToken },
          (result: { ok: boolean; error?: string }) => {
            if (!result.ok) {
              window.sessionStorage.removeItem(ROOM_SESSION_KEY)
              setRoom(null)
              setNotice(result.error || 'La sessione del tavolo non è più disponibile.')
            }
          },
        )
      }
    })

    client.on('disconnect', () => setConnected(false))
    client.on('rooms:list', setPublicRooms)
    client.on('room:state', (state: Room) => {
      setRoom(state)
      setSelected(null)
      const session = readRoomSession()
      window.sessionStorage.setItem(
        ROOM_SESSION_KEY,
        JSON.stringify({
          code: state.code,
          playerToken: playerTokenRef.current,
          playerName: window.sessionStorage.getItem(NAME_SESSION_KEY) || session?.playerName || '',
        }),
      )
    })

    return () => {
      client.disconnect()
    }
  }, [])

  const saveRoomSession = (code: string) => {
    if (!playerTokenRef.current) return
    window.sessionStorage.setItem(
      ROOM_SESSION_KEY,
      JSON.stringify({ code, playerToken: playerTokenRef.current, playerName: playerName.trim() }),
    )
  }

  const updateName = (value: string) => {
    setPlayerName(value)
    window.sessionStorage.setItem(NAME_SESSION_KEY, value)
    const session = readRoomSession()
    window.sessionStorage.setItem(
      ROOM_SESSION_KEY,
      JSON.stringify({ ...session, playerToken: playerTokenRef.current, playerName: value }),
    )
  }

  const request = useCallback(
    (event: string, data: Record<string, unknown>) =>
      new Promise<{ ok: boolean; code?: string; error?: string }>((resolve) => {
        if (!socket?.connected) return resolve({ ok: false, error: 'Connessione al server non disponibile.' })
        socket.emit(event, data, resolve)
      }),
    [socket],
  )

  const leaveRoom = () => {
    if (room) socket?.emit('room:leave', { code: room.code })
    window.sessionStorage.removeItem(ROOM_SESSION_KEY)
    setRoom(null)
    setNotice('')
  }

  const enterRoom = async (code: string) => {
    if (!playerName.trim()) {
      setNotice('Inserisci il tuo nome prima di entrare al tavolo.')
      return
    }
    const result = await request('room:join', {
      code,
      playerName: playerName.trim(),
      playerToken: playerTokenRef.current,
    })
    if (!result.ok) {
      setNotice(result.error || 'Impossibile entrare nel tavolo.')
    } else {
      if (result.code) saveRoomSession(result.code)
      setNotice('')
    }
  }

  const createRoom = async ({
    name,
    maxPlayers,
    isPrivate,
  }: {
    name: string
    maxPlayers: number
    isPrivate: boolean
  }) => {
    if (!playerName.trim()) {
      setNotice('Inserisci il tuo nome prima di aprire un tavolo.')
      return
    }
    const result = await request('room:create', {
      name,
      playerName: playerName.trim(),
      playerToken: playerTokenRef.current,
      maxPlayers,
      isPrivate,
    })
    if (!result.ok) {
      setNotice(result.error || 'Impossibile creare il tavolo.')
    } else {
      if (result.code) saveRoomSession(result.code)
      setNotice('')
    }
  }

  const startPractice = async () => {
    const cleanName = playerName.trim() || 'Giocatore'
    if (!playerName.trim()) updateName(cleanName)
    const result = await request('room:practice', {
      playerName: cleanName,
      playerToken: playerTokenRef.current,
    })
    if (!result.ok) {
      setNotice(result.error || 'Impossibile avviare la partita di allenamento.')
    } else {
      if (result.code) saveRoomSession(result.code)
      setNotice('')
    }
  }

  const startGame = async () => {
    const result = await request('room:start', { code: room?.code })
    if (!result.ok) setNotice(result.error || '')
  }

  const nextHand = async () => {
    const result = await request('room:next-hand', { code: room?.code })
    if (!result.ok) setNotice(result.error || '')
  }

  const rematch = async () => {
    const result = await request('room:rematch', { code: room?.code })
    if (!result.ok) setNotice(result.error || '')
  }

  const act = async (type: 'hold' | 'pass') => {
    const result = await request('game:action', { code: room?.code, type, cardIndex: selected })
    if (!result.ok) {
      setNotice(result.error || 'Scelta non valida.')
    } else {
      setNotice('')
    }
  }

  return (
    <main className={`app-shell ${room ? 'is-in-game' : 'is-lobby'}`}>
      <Topbar
        connected={connected}
        playerName={playerName}
        onChangeName={updateName}
        onGoHome={leaveRoom}
        inRoom={Boolean(room)}
      />

      {!room ? (
        <LobbyView
          connected={connected}
          playerName={playerName}
          onChangeName={updateName}
          publicRooms={publicRooms}
          onRefreshRooms={() => socket?.emit('rooms:list:request')}
          onCreateRoom={createRoom}
          onJoinRoom={enterRoom}
          onStartPractice={startPractice}
          initialJoinCode={initialJoinCode}
          notice={notice}
          onClearNotice={() => setNotice('')}
        />
      ) : (
        <GameTableView
          room={room}
          selectedCard={selected}
          onSelectCard={setSelected}
          onAct={act}
          onStart={startGame}
          onNextHand={nextHand}
          onRematch={rematch}
          onLeave={leaveRoom}
          notice={notice}
          onClearNotice={() => setNotice('')}
        />
      )}
    </main>
  )
}
