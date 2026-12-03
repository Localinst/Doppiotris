'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Bot,
  Check,
  Copy,
  Crown,
  FastForward,
  Link2,
  Lock,
  RotateCcw,
  Send,
  Sparkles,
  Users,
  X,
} from 'lucide-react'
import { RANK_NAMES, RULES, SUIT_NAMES, rankHand } from '@/lib/doppio-tris.mjs'
import type { Card, Player, Room, ShowdownPlayerResult, TurnEvent } from '@/lib/types'
import { NeapolitanCard } from './NeapolitanCard'

function formatCardName(card: Card) {
  const rank = RANK_NAMES[card.rank as keyof typeof RANK_NAMES] || card.rank
  const suit = SUIT_NAMES[card.suit as keyof typeof SUIT_NAMES] || card.suit
  return `${rank} di ${suit}`
}

function OpponentSeat({
  player,
  displayedScore,
  room,
  actionType,
  showdownResult,
  isWinner,
  isLeftNeighbor,
  isPassingNow,
  isSoloDrawNow,
  revealedCardCount,
  isCurrentlyRevealing,
  isComboVisible,
}: {
  player: Player
  displayedScore: number
  room: Room
  actionType?: 'hold' | 'pass'
  showdownResult?: ShowdownPlayerResult
  isWinner: boolean
  isLeftNeighbor: boolean
  isPassingNow: boolean
  isSoloDrawNow: boolean
  revealedCardCount: number
  isCurrentlyRevealing: boolean
  isComboVisible: boolean
}) {
  const isShowdown = room.phase === 'showdown' || room.phase === 'complete'
  const isHost = room.players[0]?.id === player.id

  return (
    <div
      className={`opp-seat ${isWinner ? 'is-winner' : ''} ${!player.connected ? 'is-offline' : ''} ${
        isPassingNow ? 'is-passing-turn' : ''
      } ${isCurrentlyRevealing ? 'is-revealing-now' : ''}`}
    >
      <div className="opp-plaque">
        <div className="opp-avatar">
          {player.isBot ? <Bot size={14} /> : player.name.slice(0, 1).toUpperCase()}
          {isHost && <span className="opp-host-dot" title="Capo tavolo" />}
        </div>
        <div className="opp-meta">
          <div className="opp-name-row">
            <strong>{player.name}</strong>
            {player.isBot && <span className="opp-bot-tag">BOT</span>}
            {player.hasPrivilege && (
              <span
                className="opp-priv-tag"
                title="Vincitore della mano precedente: può tenere e scambiare liberamente"
              >
                ★
              </span>
            )}
            {isLeftNeighbor && room.phase === 'playing' && (
              <span className="opp-dir-tag" title="Alla tua sinistra">
                SX
              </span>
            )}
          </div>
          <span className="opp-score">{displayedScore} pt</span>
        </div>
      </div>

      {room.phase === 'playing' && (
        <div className="opp-cards-stage">
          <div className="opp-cards">
            <NeapolitanCard back size="xs" />
            <NeapolitanCard back size="xs" />
            <NeapolitanCard back size="xs" />
          </div>
          {isPassingNow && !isSoloDrawNow && (
            <div className="opp-flying-pass" aria-hidden="true">
              <NeapolitanCard back size="xs" />
            </div>
          )}
          {isSoloDrawNow && (
            <div className="opp-flying-draw" aria-hidden="true">
              <NeapolitanCard back size="xs" />
            </div>
          )}
        </div>
      )}

      {isShowdown && showdownResult?.hand && (
        <div className="opp-reveal">
          <div className="opp-cards opp-cards-revealed">
            {showdownResult.hand.map((c, idx) => {
              const faceUp = idx < revealedCardCount
              return (
                <div
                  key={c.id}
                  className={`reveal-card-slot ${faceUp ? 'is-flipped' : 'is-hidden'}`}
                >
                  {faceUp ? <NeapolitanCard card={c} size="xs" /> : <NeapolitanCard back size="xs" />}
                </div>
              )
            })}
          </div>
          {isComboVisible ? (
            <span className={`opp-combo-pill is-popped ${isWinner ? 'is-winner' : ''}`}>
              {showdownResult.title} · {showdownResult.value} pt
            </span>
          ) : (
            <span className="opp-combo-pill is-pending">
              {isCurrentlyRevealing ? 'Scopre le carte…' : 'In attesa'}
            </span>
          )}
        </div>
      )}

      {room.phase === 'playing' && (
        <div className="opp-status-wrap">
          {!player.connected ? (
            <span className="opp-status is-warn">Offline</span>
          ) : actionType ? (
            <span className={`opp-status ${actionType === 'hold' ? 'is-locked' : 'is-ready'}`}>
              {actionType === 'hold' ? 'Resta' : 'Ha scelto'}
            </span>
          ) : player.locked ? (
            <span className="opp-status is-locked">Bloccato</span>
          ) : (
            <span className="opp-status is-waiting">Pensa…</span>
          )}
        </div>
      )}
    </div>
  )
}

export function GameTableView({
  room,
  selectedCard,
  onSelectCard,
  onAct,
  onStart,
  onNextHand,
  onRematch,
  onLeave,
  notice,
  onClearNotice,
}: {
  room: Room
  selectedCard: number | null
  onSelectCard: (index: number | null) => void
  onAct: (type: 'hold' | 'pass') => void
  onStart: () => void
  onNextHand: () => void
  onRematch: () => void
  onLeave: () => void
  notice: string
  onClearNotice: () => void
}) {
  const [copiedMode, setCopiedMode] = useState<'code' | 'link' | null>(null)
  const [rulesModalOpen, setRulesModalOpen] = useState(false)
  const [turnAnim, setTurnAnim] = useState<{
    seq: number
    boardIndex: number
    passedIds: Set<string>
    soloDrawPlayerId: string | null
    myPass: TurnEvent['myPass']
  } | null>(null)
  const [passToast, setPassToast] = useState<TurnEvent['myPass'] | null>(null)
  const [revealStep, setRevealStep] = useState(0)
  const seenTurnSeqRef = useRef<number>(room.lastTurn?.seq || 0)
  const seenShowdownKeyRef = useRef<string>('')

  const youIndex = room.players.findIndex((p) => p.isYou)
  const you = youIndex >= 0 ? room.players[youIndex] : undefined
  const isHost = room.players[0]?.isYou

  const opponents = useMemo(() => {
    if (youIndex < 0) return room.players
    return [...room.players.slice(youIndex + 1), ...room.players.slice(0, youIndex)]
  }, [room.players, youIndex])

  // Clockwise order starting from left neighbor and ending on you
  const revealOrder = useMemo(
    () => [...opponents, ...(you ? [you] : [])],
    [opponents, you],
  )

  const totalRevealSteps = revealOrder.length * 4
  const isShowdown = room.phase === 'showdown' || room.phase === 'complete'
  const showdownKey = isShowdown && room.lastResult ? `${room.hand}-${room.lastTurn?.seq || 0}` : ''

  useEffect(() => {
    const turn = room.lastTurn
    if (!turn) {
      seenTurnSeqRef.current = 0
      setTurnAnim(null)
      setPassToast(null)
      return
    }
    if (turn.seq !== seenTurnSeqRef.current) {
      seenTurnSeqRef.current = turn.seq
      const addedBoardCard = Boolean(turn.boardCard)
      setTurnAnim({
        seq: turn.seq,
        boardIndex: addedBoardCard ? room.board.length - 1 : -1,
        passedIds: new Set(turn.passedPlayerIds),
        soloDrawPlayerId: turn.soloDrawPlayerId,
        myPass: turn.myPass,
      })
      if (turn.myPass) setPassToast(turn.myPass)

      const animTimer = window.setTimeout(() => setTurnAnim(null), 2700)
      const toastTimer = window.setTimeout(() => setPassToast(null), 4800)
      return () => {
        window.clearTimeout(animTimer)
        window.clearTimeout(toastTimer)
      }
    }
  }, [room.lastTurn, room.board.length])

  // Spectacular clockwise card-by-card showdown reveal
  useEffect(() => {
    if (!showdownKey) {
      seenShowdownKeyRef.current = ''
      setRevealStep(0)
      return
    }
    if (seenShowdownKeyRef.current !== showdownKey) {
      seenShowdownKeyRef.current = showdownKey
      setRevealStep(0)
    }
  }, [showdownKey])

  useEffect(() => {
    if (!showdownKey || revealStep >= totalRevealSteps) return
    const isEndOfPlayer = revealStep % 4 === 3
    const crowded = opponents.length >= 6
    const delay = isEndOfPlayer ? (crowded ? 1150 : 1450) : crowded ? 560 : 720
    const timer = window.setTimeout(() => {
      setRevealStep((s) => Math.min(totalRevealSteps, s + 1))
    }, delay)
    return () => window.clearTimeout(timer)
  }, [showdownKey, revealStep, totalRevealSteps, opponents.length])

  const revealDone = !isShowdown || revealStep >= totalRevealSteps

  const { leftOpps, topOpps, rightOpps } = useMemo(() => {
    if (opponents.length === 0) return { leftOpps: [], topOpps: [], rightOpps: [] }
    if (opponents.length === 1) return { leftOpps: [], topOpps: [opponents[0]], rightOpps: [] }
    if (opponents.length === 2) return { leftOpps: [opponents[0]], topOpps: [], rightOpps: [opponents[1]] }
    if (opponents.length <= 5) {
      return {
        leftOpps: [opponents[0]],
        topOpps: opponents.slice(1, opponents.length - 1),
        rightOpps: [opponents[opponents.length - 1]],
      }
    }
    // For 7-10 players (6-9 opponents): place 2 on left wing (bottom-to-top clockwise),
    // 2-5 across top arc, and 2 on right wing (top-to-bottom clockwise).
    return {
      leftOpps: [opponents[1], opponents[0]],
      topOpps: opponents.slice(2, opponents.length - 2),
      rightOpps: [opponents[opponents.length - 2], opponents[opponents.length - 1]],
    }
  }, [opponents])

  const myAction = room.actions.find((a) => a.playerId === you?.id)
  const canPlay = room.phase === 'playing' && !myAction
  const pendingPlayers = room.players.filter((p) => !room.actions.some((a) => a.playerId === p.id))

  const liveHandEval = useMemo(() => {
    if (!room.myHand.length) return null
    return rankHand([...room.myHand, ...room.board])
  }, [room.myHand, room.board])

  const winnerPointsMap = useMemo(() => {
    const map = new Map<string, number>()
    if (isShowdown && room.lastResult) {
      room.lastResult.winners.forEach((w) => map.set(w.id, w.points))
    }
    return map
  }, [isShowdown, room.lastResult])

  const getDisplayedScore = (p: Player) => {
    if (isShowdown && !revealDone) {
      return Math.max(0, p.score - (winnerPointsMap.get(p.id) || 0))
    }
    return p.score
  }

  const leaderboard = useMemo(
    () => [...room.players].sort((a, b) => getDisplayedScore(b) - getDisplayedScore(a)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [room.players, isShowdown, revealDone, winnerPointsMap],
  )

  const winnerIds = useMemo(
    () => new Set(room.lastResult?.winners.map((w) => w.id) || []),
    [room.lastResult],
  )

  const resultByPlayer = useMemo(() => {
    const map = new Map<string, ShowdownPlayerResult>()
    room.lastResult?.results.forEach((r) => map.set(r.id, r))
    return map
  }, [room.lastResult])

  const leftNeighbor = opponents[0]
  const myShowdown = you ? resultByPlayer.get(you.id) : undefined

  const activeRevealPlayer =
    isShowdown && !revealDone ? revealOrder[Math.floor(revealStep / 4)] : undefined
  const activeRevealResult = activeRevealPlayer
    ? resultByPlayer.get(activeRevealPlayer.id)
    : undefined
  const activePlayerSubstep = revealStep % 4

  const youOrderIndex = you ? revealOrder.findIndex((p) => p.id === you.id) : -1
  const youBaseStep = youOrderIndex * 4
  const isYouRevealingNow =
    isShowdown && !revealDone && youOrderIndex >= 0 && revealStep >= youBaseStep && revealStep < youBaseStep + 4
  const isYouComboVisible = !isShowdown || revealDone || (youOrderIndex >= 0 && revealStep >= youBaseStep + 3)

  const copyText = (text: string, mode: 'code' | 'link') => {
    void navigator.clipboard?.writeText(text)
    setCopiedMode(mode)
    window.setTimeout(() => setCopiedMode((prev) => (prev === mode ? null : prev)), 2000)
  }

  const inviteUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/?code=${room.code}` : room.code

  const renderOpponent = (opp: Player) => {
    const act = room.actions.find((a) => a.playerId === opp.id)?.type
    const orderIdx = revealOrder.findIndex((p) => p.id === opp.id)
    const baseStep = orderIdx * 4
    const revealedCardCount = revealDone
      ? 3
      : revealStep < baseStep
        ? 0
        : Math.min(3, revealStep - baseStep + 1)
    const isCurrentlyRevealing =
      isShowdown && !revealDone && revealStep >= baseStep && revealStep < baseStep + 4
    const isComboVisible = revealDone || revealStep >= baseStep + 3

    return (
      <OpponentSeat
        key={opp.id}
        player={opp}
        displayedScore={getDisplayedScore(opp)}
        room={room}
        actionType={act}
        showdownResult={resultByPlayer.get(opp.id)}
        isWinner={revealDone && winnerIds.has(opp.id)}
        isLeftNeighbor={leftNeighbor?.id === opp.id}
        isPassingNow={Boolean(turnAnim?.passedIds.has(opp.id))}
        isSoloDrawNow={turnAnim?.soloDrawPlayerId === opp.id}
        revealedCardCount={revealedCardCount}
        isCurrentlyRevealing={isCurrentlyRevealing}
        isComboVisible={isComboVisible}
      />
    )
  }

  const hasPassThisTurn = Boolean(turnAnim && turnAnim.passedIds.size > 0)
  const missingSeats = Math.max(0, room.maxPlayers - room.players.length)

  return (
    <div className="game-wrap">
      <div className="game-header-bar">
        <button type="button" className="back-btn" onClick={onLeave}>
          <ArrowLeft size={15} /> Esci dal tavolo
        </button>

        <div className="table-identity">
          <span className="table-title">{room.name}</span>
          {room.isPractice ? (
            <span className="practice-pill">
              <Bot size={13} /> ALLENAMENTO 5 GIOCATORI
            </span>
          ) : (
            <button
              type="button"
              className="table-code-pill"
              onClick={() => copyText(room.code, 'code')}
              title="Copia codice tavolo"
            >
              <span>CODICE</span>
              <b>{room.code}</b>
              {copiedMode === 'code' ? <Check size={13} /> : <Copy size={13} />}
            </button>
          )}
        </div>

        <div className="goal-pill">
          TRAGUARDO <strong>25 PT</strong>
        </div>
      </div>

      <div className="game-columns">
        <section className="table-walnut-rim">
          <div className={`table-baize ${opponents.length >= 6 ? 'is-crowded' : ''}`}>
            <div className="table-inlay-ring" aria-hidden="true" />

            {/* ALL OPPONENTS GRID FOR MOBILE/COMPACT VIEWPORTS */}
            {opponents.length > 0 && (
              <div
                className="felt-mobile-opps"
                data-count={opponents.length}
                aria-label="Giocatori al tavolo"
              >
                {opponents.map(renderOpponent)}
              </div>
            )}

            {/* TOP ARC OPPONENTS (DESKTOP/TABLET) */}
            <div className="felt-top-row">
              {topOpps.length > 0 ? (
                topOpps.map(renderOpponent)
              ) : (
                <div className="table-watermark" aria-hidden="true">
                  DOPPIO TRIS
                </div>
              )}
            </div>

            {/* MIDDLE ROW: LEFT SEAT(S) + CENTER BOARD + RIGHT SEAT(S) */}
            <div className="felt-mid-row">
              <div className="felt-wing felt-wing-left">
                <div className="felt-wing-stack">{leftOpps.map(renderOpponent)}</div>
              </div>

              <div className="felt-center-stage">
                <div className="stage-phase-pill">
                  {room.phase === 'lobby' && `IN ATTESA · ${room.players.length}/${room.maxPlayers} SEDUTI`}
                  {room.phase === 'playing' &&
                    (room.round >= 4
                      ? `MANO ${room.hand || 1} · ULTIMO GIRO (3 CARTE SUL BANCO)`
                      : `MANO ${room.hand || 1} · GIRO ${room.round || 1} DI 4`)}
                  {room.phase === 'showdown' && `MANO ${room.hand || 1} · SHOWDOWN`}
                  {room.phase === 'complete' && 'PARTITA CONCLUSA'}
                </div>

                <div className="board-deck-area">
                  {room.phase !== 'lobby' && (
                    <div
                      className={`deck-pile ${
                        turnAnim && (turnAnim.boardIndex >= 0 || turnAnim.soloDrawPlayerId)
                          ? 'is-drawing'
                          : ''
                      }`}
                      title="Mazzo napoletano"
                    >
                      <NeapolitanCard back size="sm" />
                      <span>Mazzo</span>
                    </div>
                  )}

                  <div className="board-slots-row">
                    {[0, 1, 2].map((slot) =>
                      room.board[slot] ? (
                        <div
                          key={`${room.hand}-${room.board[slot].id}`}
                          className={`board-card-wrap ${
                            turnAnim?.boardIndex === slot
                              ? hasPassThisTurn
                                ? 'is-dealing is-dealing-delayed'
                                : 'is-dealing'
                              : ''
                          }`}
                        >
                          <NeapolitanCard card={room.board[slot]} size="md" />
                        </div>
                      ) : (
                        <div key={slot} className="board-empty-slot">
                          <span>{slot + 1}</span>
                        </div>
                      ),
                    )}
                  </div>
                </div>

                {passToast && room.phase === 'playing' && (
                  <div className="pass-feedback-pill" role="status">
                    {passToast.fromDeck ? (
                      <span>
                        Unico a cambiare: scartata <b>{formatCardName(passToast.passedCard)}</b> ·
                        pescata <b>{formatCardName(passToast.receivedCard)}</b> dal mazzo
                      </span>
                    ) : (
                      <span>
                        Passata <b>{formatCardName(passToast.passedCard)}</b> →{' '}
                        {passToast.toPlayerName} · Ricevuta{' '}
                        <b>{formatCardName(passToast.receivedCard)}</b> da{' '}
                        {passToast.fromPlayerName}
                      </span>
                    )}
                  </div>
                )}

                {room.phase === 'lobby' && (
                  <p className="stage-caption">
                    {isHost
                      ? missingSeats > 0
                        ? `Seduti ${room.players.length}/${room.maxPlayers} · puoi aspettare altri amici o avviare subito riempiendo ${missingSeats === 1 ? 'il posto mancante con 1 bot' : `i ${missingSeats} posti mancanti con i bot`}.`
                        : 'Il tavolo è al completo: distribuisci quando vuoi.'
                      : `In attesa che ${room.players[0]?.name} distribuisca le carte…`}
                  </p>
                )}

                {room.phase === 'playing' && !passToast && (
                  <p className="stage-caption">
                    {myAction
                      ? pendingPlayers.length > 0
                        ? `Scelta registrata · attesa di ${pendingPlayers.map((p) => p.name).join(', ')}`
                        : 'Tutti pronti · si risolve il giro…'
                      : you?.locked
                        ? 'Hai già bloccato la tua mano: conferma per proseguire.'
                        : room.round >= 4
                          ? 'Tutte e 3 le carte sul banco sono scoperte: ultimo scambio prima dello showdown!'
                          : 'Scegli una carta da passare a sinistra o resta con le tue.'}
                  </p>
                )}

                {isShowdown && !revealDone && activeRevealPlayer && activeRevealResult && (
                  <div className="showdown-spotlight-stage" role="status" key={activeRevealPlayer.id}>
                    <div className="spotlight-head">
                      <div className="spotlight-player-tag">
                        <Sparkles size={14} />
                        <span>
                          {activeRevealPlayer.isYou
                            ? `LE TUE CARTE · ${activeRevealPlayer.name}`
                            : `IN EVIDENZA · ${activeRevealPlayer.name}`}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="skip-reveal-btn"
                        onClick={() => setRevealStep(totalRevealSteps)}
                      >
                        Salta <FastForward size={12} />
                      </button>
                    </div>

                    <div className="spotlight-cards-row">
                      {activeRevealResult.hand.map((card, idx) => {
                        const shownCount = Math.min(3, activePlayerSubstep + 1)
                        const isFaceUp = idx < shownCount
                        return (
                          <div
                            key={card.id}
                            className={`spotlight-card-slot ${isFaceUp ? 'is-flipped' : 'is-covered'}`}
                          >
                            {isFaceUp ? (
                              <NeapolitanCard card={card} size="md" />
                            ) : (
                              <NeapolitanCard back size="md" />
                            )}
                          </div>
                        )
                      })}
                    </div>

                    <div className="spotlight-footer">
                      {activePlayerSubstep >= 3 ? (
                        <span className="spotlight-combo-badge">
                          {activeRevealResult.title} · +{activeRevealResult.value} pt
                        </span>
                      ) : (
                        <span className="spotlight-progress">
                          Scopre carta {Math.min(3, activePlayerSubstep + 1)} di 3…
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {isShowdown && revealDone && room.lastResult && (
                  <div className={`showdown-card ${room.phase === 'complete' ? 'is-final' : ''}`}>
                    <div className="showdown-card-head">
                      <Crown size={18} />
                      <div>
                        <strong>
                          {room.lastResult.winners[0]?.name} vince
                          {room.phase === 'complete' ? ' la partita!' : ' la mano!'}
                        </strong>
                        <span>
                          {room.lastResult.winners[0]?.title} · +{room.lastResult.winners[0]?.points}{' '}
                          {room.lastResult.winners[0]?.points === 1 ? 'punto' : 'punti'}
                        </span>
                      </div>
                    </div>

                    {isHost && (
                      <div className="showdown-card-cta">
                        {room.phase === 'showdown' ? (
                          <button type="button" className="btn btn-gold" onClick={onNextHand}>
                            Prossima mano <ArrowRight size={15} />
                          </button>
                        ) : (
                          <button type="button" className="btn btn-gold" onClick={onRematch}>
                            <RotateCcw size={15} /> Nuova partita
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="felt-wing felt-wing-right">
                <div className="felt-wing-stack">{rightOpps.map(renderOpponent)}</div>
              </div>
            </div>

            {/* BOTTOM DOCK: ALWAYS YOU (POV) */}
            <div className="felt-bottom-dock">
              {room.phase === 'lobby' && (
                <div className="lobby-dock">
                  <div className="you-bar">
                    <span className="you-badge">TU</span>
                    <strong>{you?.name || 'Tu'}</strong>
                    <span className="you-score">{you?.score ?? 0} / 25 pt</span>
                  </div>

                  {isHost ? (
                    <div className="lobby-dock-actions">
                      <button type="button" className="btn btn-gold" onClick={onStart}>
                        {missingSeats > 0
                          ? room.players.length < 2
                            ? `Avvia subito con ${missingSeats} bot`
                            : `Distribuisci (+${missingSeats} bot)`
                          : 'Distribuisci le carte'}{' '}
                        <ArrowRight size={16} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-felt-ghost"
                        onClick={() => copyText(inviteUrl, 'link')}
                      >
                        {copiedMode === 'link' ? <Check size={15} /> : <Link2 size={15} />}
                        {copiedMode === 'link' ? 'Link copiato!' : 'Copia link invito'}
                      </button>
                    </div>
                  ) : (
                    <div className="waiting-host-pill">
                      <span className="pulse-dot" />
                      Pronto al tavolo · in attesa del mazziere ({room.players[0]?.name})
                    </div>
                  )}
                </div>
              )}

              {room.phase !== 'lobby' && (
                <div
                  className={`player-dock ${isYouRevealingNow ? 'is-revealing-now' : ''} ${
                    isShowdown && revealDone && you && winnerIds.has(you.id) ? 'is-you-winner' : ''
                  }`}
                >
                  <div className="player-dock-bar">
                    <div className="you-bar">
                      <span className="you-badge">TU</span>
                      <strong>{you?.name}</strong>
                      <span className="you-score">{you ? getDisplayedScore(you) : 0} pt</span>
                      {you?.hasPrivilege && (
                        <span
                          className="you-priv-badge"
                          title="Hai vinto la mano precedente: puoi tenere e cambiare quante volte vuoi"
                        >
                          ★ LIBERO
                        </span>
                      )}
                    </div>

                    {liveHandEval && (
                      <div
                        className={`live-combo-pill ${
                          isShowdown && isYouComboVisible ? 'is-showdown-lit' : ''
                        }`}
                      >
                        <span>
                          {room.phase === 'playing'
                            ? 'Punto attuale:'
                            : isYouComboVisible
                              ? 'Tua mano:'
                              : 'Rivelazione…'}
                        </span>
                        {(!isShowdown || isYouComboVisible) && (
                          <>
                            <strong>{myShowdown ? myShowdown.title : liveHandEval.title}</strong>
                            {(myShowdown?.value ?? liveHandEval.value) > 0 && (
                              <b>+{myShowdown ? myShowdown.value : liveHandEval.value}</b>
                            )}
                          </>
                        )}
                      </div>
                    )}
                  </div>

                  {you?.hasPrivilege && room.phase === 'playing' && (
                    <div className="privilege-hint">
                      ★ Privilegio vincitore: puoi stare fermo e poi cambiare idea nei giri successivi.
                    </div>
                  )}

                  <div className="my-hand-stage">
                    {turnAnim?.myPass && (
                      <div
                        className={`my-pass-ghost ${
                          turnAnim.myPass.fromDeck ? 'is-discard-to-deck' : ''
                        }`}
                        aria-hidden="true"
                      >
                        <NeapolitanCard card={turnAnim.myPass.passedCard} size="md" />
                      </div>
                    )}

                    <div className="my-hand-row">
                      {room.myHand.map((card, i) => {
                        const isArriving = turnAnim?.myPass?.receivedCard.id === card.id
                        const isFromDeck = Boolean(isArriving && turnAnim?.myPass?.fromDeck)
                        const isShowdownSpotlight =
                          isYouRevealingNow && i === Math.min(2, activePlayerSubstep)
                        return (
                          <div
                            key={card.id}
                            className={`my-hand-slot ${
                              isArriving ? (isFromDeck ? 'is-card-arriving is-from-deck' : 'is-card-arriving') : ''
                            } ${isShowdownSpotlight ? 'is-showdown-spotlight' : ''}`}
                          >
                            <NeapolitanCard
                              card={card}
                              size="lg"
                              selected={selectedCard === i}
                              disabled={!canPlay || Boolean(you?.locked)}
                              badge={selectedCard === i ? 'PASSA' : undefined}
                              onClick={
                                canPlay && !you?.locked
                                  ? () => onSelectCard(selectedCard === i ? null : i)
                                  : undefined
                              }
                            />
                          </div>
                        )
                      })}
                    </div>
                  </div>

                  {room.phase === 'playing' && (
                    <div className="player-actions-bar">
                      {!myAction ? (
                        you?.locked ? (
                          <button type="button" className="btn btn-gold" onClick={() => onAct('hold')}>
                            <Lock size={15} /> Mano bloccata · Conferma giro
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              className="btn btn-felt-ghost"
                              disabled={!canPlay}
                              onClick={() => onAct('hold')}
                            >
                              <Lock size={15} />{' '}
                              {you?.hasPrivilege ? 'Resto per questo giro' : 'Resto con le mie'}
                            </button>
                            <button
                              type="button"
                              className="btn btn-gold"
                              disabled={!canPlay || selectedCard === null}
                              onClick={() => onAct('pass')}
                            >
                              <Send size={15} />
                              {leftNeighbor ? `Passa a ${leftNeighbor.name}` : 'Passa a sinistra'}
                            </button>
                          </>
                        )
                      ) : (
                        <div className="waiting-host-pill">
                          <span className="pulse-dot" />
                          {myAction.type === 'hold'
                            ? you?.hasPrivilege
                              ? 'Resti per questo giro (puoi ancora cambiare nei prossimi).'
                              : 'Hai scelto di restare fino a fine mano.'
                            : 'Carta selezionata per lo scambio.'}{' '}
                          {pendingPlayers.length > 0
                            ? `Manca ${pendingPlayers.map((p) => p.name).join(', ')}…`
                            : 'Giro in corso…'}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* RIGHT SIDEBAR */}
        <aside className="game-sidebar">
          <div className="paper-panel sidebar-card">
            <div className="sidebar-head">
              <div>
                <span className="kicker">LA PARTITA</span>
                <h2>Classifica</h2>
              </div>
              <span className="phase-tag">
                {room.phase === 'lobby'
                  ? 'ATTESA'
                  : room.phase === 'playing'
                    ? `MANO ${room.hand || 1}`
                    : room.phase === 'complete'
                      ? 'FINALE'
                      : 'PUNTEGGI'}
              </span>
            </div>

            <div className="standings-list">
              {leaderboard.map((p, idx) => {
                const scoreVal = getDisplayedScore(p)
                return (
                  <div key={p.id} className={`standing-row ${p.isYou ? 'is-you' : ''}`}>
                    <span className="standing-rank">{idx + 1}</span>
                    <div className="standing-info">
                      <div className="standing-name">
                        <strong>{p.name}</strong>
                        {p.isYou && <span className="tag-you">TU</span>}
                        {p.isBot && <span className="tag-bot">BOT</span>}
                        {p.hasPrivilege && (
                          <span className="tag-priv" title="Privilegio vincitore">
                            ★
                          </span>
                        )}
                        {!p.connected && <span className="tag-off">OFF</span>}
                      </div>
                      <div className="standing-bar">
                        <span style={{ width: `${Math.min(100, (scoreVal / 25) * 100)}%` }} />
                      </div>
                    </div>
                    <div className="standing-pts">
                      <b>{scoreVal}</b>
                      <small>/25</small>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {room.isPractice ? (
            <div className="paper-panel sidebar-card">
              <div className="sidebar-head">
                <div>
                  <span className="kicker">ALLENAMENTO</span>
                  <h3>Tavolo vs 4 Bot</h3>
                </div>
                <Bot size={16} className="muted-icon" />
              </div>
              <p className="sidebar-desc">
                Partita a 5 contro Ciro, Elena, Marco e Sofia. Ogni mano ha 4 giri (incluso l’ultimo a
                banco scoperto).
              </p>
            </div>
          ) : (
            <div className="paper-panel sidebar-card">
              <div className="sidebar-head">
                <div>
                  <span className="kicker">INVITO RAPIDO</span>
                  <h3>Porta gli amici</h3>
                </div>
                <Users size={16} className="muted-icon" />
              </div>
              <p className="sidebar-desc">
                Condividi il codice o copia il link diretto per sedersi a questo tavolo.
              </p>
              <div className="invite-actions">
                <button
                  type="button"
                  className="code-copy-box"
                  onClick={() => copyText(room.code, 'code')}
                >
                  <span>{room.code}</span>
                  <small>{copiedMode === 'code' ? 'Copiato' : 'Copia codice'}</small>
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-full btn-sm"
                  onClick={() => copyText(inviteUrl, 'link')}
                >
                  {copiedMode === 'link' ? <Check size={14} /> : <Link2 size={14} />}
                  {copiedMode === 'link' ? 'Link copiato negli appunti' : 'Copia link d’invito'}
                </button>
              </div>
            </div>
          )}

          <div className="paper-panel sidebar-card">
            <div className="sidebar-head">
              <div>
                <span className="kicker">PROMEMORIA</span>
                <h3>Combinazioni</h3>
              </div>
              <BookOpen size={16} className="muted-icon" />
            </div>

            <div className="mini-rules-list">
              {RULES.slice(0, 6).map((r) => (
                <div key={r.name} className="mini-rule-item">
                  <span>{r.name}</span>
                  <b>+{r.points}</b>
                </div>
              ))}
            </div>

            <button
              type="button"
              className="btn-link"
              onClick={() => setRulesModalOpen(true)}
            >
              Vedi tutte le 11 combinazioni <ArrowRight size={13} />
            </button>
          </div>

          {notice && (
            <div className="sidebar-notice" role="status">
              <span>{notice}</span>
              <button type="button" onClick={onClearNotice} aria-label="Chiudi avviso">
                <X size={14} />
              </button>
            </div>
          )}
        </aside>
      </div>

      {rulesModalOpen && (
        <div
          className="modal-overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setRulesModalOpen(false)
          }}
        >
          <section className="rules-modal" role="dialog" aria-modal="true" aria-labelledby="rules-modal-title">
            <button
              type="button"
              className="modal-close-btn"
              onClick={() => setRulesModalOpen(false)}
              aria-label="Chiudi"
            >
              <X size={18} />
            </button>
            <span className="kicker">SCALA DEI PUNTEGGI</span>
            <h2 id="rules-modal-title">Tutte le combinazioni</h2>
            <p className="rules-modal-sub">
              Si combinano le tue 3 carte con le 3 carte scoperte sul banco. Vale solo il punteggio
              della combinazione più alta. <strong>Nessun pareggio:</strong> a parità di punteggio
              vince l’ordine dei semi <strong>Denari &gt; Spade &gt; Coppe &gt; Bastoni</strong>.
            </p>
            <div className="rules-modal-list">
              {RULES.map((rule) => (
                <div key={rule.name} className="rules-modal-row">
                  <div>
                    <strong>{rule.name}</strong>
                    <small>{rule.desc}</small>
                  </div>
                  <span>+{rule.points}</span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  )
}
