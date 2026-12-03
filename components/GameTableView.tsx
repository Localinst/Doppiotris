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
  Link2,
  Lock,
  RotateCcw,
  Send,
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
  room,
  actionType,
  showdownResult,
  isWinner,
  isLeftNeighbor,
  isPassingNow,
}: {
  player: Player
  room: Room
  actionType?: 'hold' | 'pass'
  showdownResult?: ShowdownPlayerResult
  isWinner: boolean
  isLeftNeighbor: boolean
  isPassingNow: boolean
}) {
  const isShowdown = room.phase === 'showdown' || room.phase === 'complete'
  const isHost = room.players[0]?.id === player.id

  return (
    <div
      className={`opp-seat ${isWinner ? 'is-winner' : ''} ${!player.connected ? 'is-offline' : ''} ${
        isPassingNow ? 'is-passing-turn' : ''
      }`}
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
            {isLeftNeighbor && room.phase === 'playing' && (
              <span className="opp-dir-tag" title="Alla tua sinistra">
                SX
              </span>
            )}
          </div>
          <span className="opp-score">{player.score} pt</span>
        </div>
      </div>

      {room.phase === 'playing' && (
        <div className="opp-cards-stage">
          <div className="opp-cards">
            <NeapolitanCard back size="xs" />
            <NeapolitanCard back size="xs" />
            <NeapolitanCard back size="xs" />
          </div>
          {isPassingNow && (
            <div className="opp-flying-pass" aria-hidden="true">
              <NeapolitanCard back size="xs" />
            </div>
          )}
        </div>
      )}

      {isShowdown && showdownResult?.hand && (
        <div className="opp-reveal">
          <div className="opp-cards opp-cards-revealed">
            {showdownResult.hand.map((c) => (
              <NeapolitanCard key={c.id} card={c} size="xs" />
            ))}
          </div>
          <span className={`opp-combo-pill ${isWinner ? 'is-winner' : ''}`}>
            {showdownResult.title} · {showdownResult.value} pt
          </span>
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
    myPass: TurnEvent['myPass']
  } | null>(null)
  const [passToast, setPassToast] = useState<TurnEvent['myPass'] | null>(null)
  const seenTurnSeqRef = useRef<number>(room.lastTurn?.seq || 0)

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
      setTurnAnim({
        seq: turn.seq,
        boardIndex: room.board.length - 1,
        passedIds: new Set(turn.passedPlayerIds),
        myPass: turn.myPass,
      })
      if (turn.myPass) setPassToast(turn.myPass)

      const animTimer = window.setTimeout(() => setTurnAnim(null), 1350)
      const toastTimer = window.setTimeout(() => setPassToast(null), 3400)
      return () => {
        window.clearTimeout(animTimer)
        window.clearTimeout(toastTimer)
      }
    }
  }, [room.lastTurn, room.board.length])

  const youIndex = room.players.findIndex((p) => p.isYou)
  const you = youIndex >= 0 ? room.players[youIndex] : undefined
  const isHost = room.players[0]?.isYou

  const opponents = useMemo(() => {
    if (youIndex < 0) return room.players
    return [...room.players.slice(youIndex + 1), ...room.players.slice(0, youIndex)]
  }, [room.players, youIndex])

  const { leftOpp, topOpps, rightOpp } = useMemo(() => {
    if (opponents.length === 0) return { leftOpp: null, topOpps: [], rightOpp: null }
    if (opponents.length === 1) return { leftOpp: null, topOpps: [opponents[0]], rightOpp: null }
    if (opponents.length === 2) return { leftOpp: opponents[0], topOpps: [], rightOpp: opponents[1] }
    return {
      leftOpp: opponents[0],
      topOpps: opponents.slice(1, opponents.length - 1),
      rightOpp: opponents[opponents.length - 1],
    }
  }, [opponents])

  const myAction = room.actions.find((a) => a.playerId === you?.id)
  const canPlay = room.phase === 'playing' && !myAction
  const pendingPlayers = room.players.filter((p) => !room.actions.some((a) => a.playerId === p.id))

  const liveHandEval = useMemo(() => {
    if (!room.myHand.length) return null
    return rankHand([...room.myHand, ...room.board])
  }, [room.myHand, room.board])

  const leaderboard = useMemo(
    () => [...room.players].sort((a, b) => b.score - a.score),
    [room.players],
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

  const copyText = (text: string, mode: 'code' | 'link') => {
    void navigator.clipboard?.writeText(text)
    setCopiedMode(mode)
    window.setTimeout(() => setCopiedMode((prev) => (prev === mode ? null : prev)), 2000)
  }

  const inviteUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/?code=${room.code}` : room.code

  const renderOpponent = (opp: Player) => {
    const act = room.actions.find((a) => a.playerId === opp.id)?.type
    return (
      <OpponentSeat
        key={opp.id}
        player={opp}
        room={room}
        actionType={act}
        showdownResult={resultByPlayer.get(opp.id)}
        isWinner={winnerIds.has(opp.id)}
        isLeftNeighbor={leftNeighbor?.id === opp.id}
        isPassingNow={Boolean(turnAnim?.passedIds.has(opp.id))}
      />
    )
  }

  const hasPassThisTurn = Boolean(turnAnim && turnAnim.passedIds.size > 0)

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
          <div className="table-baize">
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

            {/* MIDDLE ROW: LEFT SEAT + CENTER BOARD + RIGHT SEAT */}
            <div className="felt-mid-row">
              <div className="felt-wing felt-wing-left">
                {leftOpp && renderOpponent(leftOpp)}
              </div>

              <div className="felt-center-stage">
                <div className="stage-phase-pill">
                  {room.phase === 'lobby' && `IN ATTESA · ${room.players.length}/${room.maxPlayers} SEDUTI`}
                  {room.phase === 'playing' && `MANO ${room.hand || 1} · GIRO ${room.round || 1} DI 3`}
                  {room.phase === 'showdown' && `MANO ${room.hand || 1} · SHOWDOWN`}
                  {room.phase === 'complete' && 'PARTITA CONCLUSA'}
                </div>

                <div className="board-deck-area">
                  {room.phase !== 'lobby' && (
                    <div
                      className={`deck-pile ${turnAnim && turnAnim.boardIndex >= 0 ? 'is-drawing' : ''}`}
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
                    <span>
                      Passata <b>{formatCardName(passToast.passedCard)}</b> → {passToast.toPlayerName}
                      {' · '}Ricevuta <b>{formatCardName(passToast.receivedCard)}</b> da{' '}
                      {passToast.fromPlayerName}
                    </span>
                  </div>
                )}

                {room.phase === 'lobby' && (
                  <p className="stage-caption">
                    {room.players.length < 2
                      ? 'Invita almeno un altro giocatore per dare le carte.'
                      : isHost
                        ? 'Il tavolo è pronto: distribuisci quando vuoi.'
                        : `In attesa che ${room.players[0]?.name} distribuisca le carte…`}
                  </p>
                )}

                {room.phase === 'playing' && !passToast && (
                  <p className="stage-caption">
                    {myAction
                      ? pendingPlayers.length > 0
                        ? `Scelta registrata · attesa di ${pendingPlayers.map((p) => p.name).join(', ')}`
                        : 'Tutti pronti · si gira la carta…'
                      : you?.locked
                        ? 'Hai già bloccato la tua mano: conferma per girare la prossima carta.'
                        : 'Scegli una carta da passare a sinistra o resta con le tue.'}
                  </p>
                )}

                {(room.phase === 'showdown' || room.phase === 'complete') && room.lastResult && (
                  <div className={`showdown-card ${room.phase === 'complete' ? 'is-final' : ''}`}>
                    <div className="showdown-card-head">
                      <Crown size={18} />
                      <div>
                        <strong>
                          {room.lastResult.winners.map((w) => w.name).join(' e ')}{' '}
                          {room.lastResult.winners.length === 1 ? 'vince' : 'pareggiano'}
                          {room.phase === 'complete' ? ' la partita!' : ' la mano!'}
                        </strong>
                        <span>
                          {room.lastResult.winners[0]?.title} · +{room.lastResult.winners[0]?.points} punti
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
                {rightOpp && renderOpponent(rightOpp)}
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
                      <button
                        type="button"
                        className="btn btn-gold"
                        disabled={room.players.length < 2}
                        onClick={onStart}
                      >
                        Distribuisci le carte <ArrowRight size={16} />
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
                <div className="player-dock">
                  <div className="player-dock-bar">
                    <div className="you-bar">
                      <span className="you-badge">TU</span>
                      <strong>{you?.name}</strong>
                      <span className="you-score">{you?.score ?? 0} pt</span>
                    </div>

                    {liveHandEval && (
                      <div className="live-combo-pill">
                        <span>{room.phase === 'playing' ? 'Punto attuale:' : 'Tua mano:'}</span>
                        <strong>{myShowdown ? myShowdown.title : liveHandEval.title}</strong>
                        {(myShowdown?.value ?? liveHandEval.value) > 0 && (
                          <b>+{myShowdown ? myShowdown.value : liveHandEval.value}</b>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="my-hand-stage">
                    {turnAnim?.myPass && (
                      <div className="my-pass-ghost" aria-hidden="true">
                        <NeapolitanCard card={turnAnim.myPass.passedCard} size="md" />
                      </div>
                    )}

                    <div className="my-hand-row">
                      {room.myHand.map((card, i) => {
                        const isArriving = turnAnim?.myPass?.receivedCard.id === card.id
                        return (
                          <div
                            key={card.id}
                            className={`my-hand-slot ${isArriving ? 'is-card-arriving' : ''}`}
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
                              <Lock size={15} /> Resto con le mie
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
                            ? 'Hai scelto di restare.'
                            : 'Carta passata a sinistra.'}{' '}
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
              {leaderboard.map((p, idx) => (
                <div key={p.id} className={`standing-row ${p.isYou ? 'is-you' : ''}`}>
                  <span className="standing-rank">{idx + 1}</span>
                  <div className="standing-info">
                    <div className="standing-name">
                      <strong>{p.name}</strong>
                      {p.isYou && <span className="tag-you">TU</span>}
                      {p.isBot && <span className="tag-bot">BOT</span>}
                      {!p.connected && <span className="tag-off">OFF</span>}
                    </div>
                    <div className="standing-bar">
                      <span style={{ width: `${Math.min(100, (p.score / 25) * 100)}%` }} />
                    </div>
                  </div>
                  <div className="standing-pts">
                    <b>{p.score}</b>
                    <small>/25</small>
                  </div>
                </div>
              ))}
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
                Stai giocando una partita a 5 contro Ciro, Elena, Marco e Sofia. I bot ragionano in base al punto e al banco.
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
              della combinazione più alta.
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
