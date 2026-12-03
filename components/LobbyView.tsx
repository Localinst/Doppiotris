'use client'

import { useState } from 'react'
import { ArrowRight, Bot, KeyRound, Lock, Plus, RefreshCw, Users } from 'lucide-react'
import { RULES } from '@/lib/doppio-tris.mjs'
import type { Card, PublicRoom } from '@/lib/types'
import { NeapolitanCard } from './NeapolitanCard'
import { SuitMark } from './SuitMark'

const SHOWCASE_CARDS: Card[] = [
  { id: 'show-1', suit: 'denara', rank: 'A' },
  { id: 'show-2', suit: 'coppe', rank: '9' },
  { id: 'show-3', suit: 'spade', rank: '10' },
  { id: 'show-4', suit: 'bastoni', rank: '7' },
]

export function LobbyView({
  connected,
  playerName,
  onChangeName,
  publicRooms,
  onRefreshRooms,
  onCreateRoom,
  onJoinRoom,
  onStartPractice,
  initialJoinCode = '',
  notice,
  onClearNotice,
}: {
  connected: boolean
  playerName: string
  onChangeName: (name: string) => void
  publicRooms: PublicRoom[]
  onRefreshRooms: () => void
  onCreateRoom: (opts: { name: string; maxPlayers: number; isPrivate: boolean }) => void
  onJoinRoom: (code: string) => void
  onStartPractice: () => void
  initialJoinCode?: string
  notice: string
  onClearNotice: () => void
}) {
  const [tab, setTab] = useState<'create' | 'join'>(initialJoinCode ? 'join' : 'create')
  const [roomName, setRoomName] = useState('Tavolo del Circolo')
  const [maxPlayers, setMaxPlayers] = useState(4)
  const [isPrivate, setIsPrivate] = useState(false)
  const [joinCode, setJoinCode] = useState(initialJoinCode)

  return (
    <div className="lobby-wrap">
      <section className="hero-band">
        <div className="hero-copy">
          <div className="hero-suits" aria-hidden="true">
            <SuitMark suit="denara" />
            <SuitMark suit="coppe" />
            <SuitMark suit="spade" />
            <SuitMark suit="bastoni" />
            <span>MAZZO NAPOLETANO · 40 CARTE</span>
          </div>
          <h1>
            Doppio Tris,
            <br />
            <em>come al tavolo del bar.</em>
          </h1>
          <p className="hero-lead">
            Tre carte coperte in mano e tre che si girano sul banco, una alla volta.
            Passa a sinistra per migliorare il punto oppure resta fermo e difendi il tuo gioco.
            Chi arriva prima a <strong>25 punti</strong> vince la partita.
          </p>
          <div className="hero-facts">
            <div>
              <strong>4–10</strong>
              <span>Giocatori al tavolo</span>
            </div>
            <div>
              <strong>4 giri</strong>
              <span>Per ogni mano</span>
            </div>
            <div>
              <strong>25 pt</strong>
              <span>Traguardo finale</span>
            </div>
          </div>

          <div className="hero-practice-cta">
            <button
              type="button"
              className="btn btn-primary"
              disabled={!connected}
              onClick={onStartPractice}
            >
              <Bot size={16} /> Allenati contro 4 bot (partita a 5)
            </button>
          </div>
        </div>

        <div className="hero-felt-preview" aria-hidden="true">
          <div className="hero-felt-rim">
            <div className="hero-felt-baize">
              <div className="hero-card-fan">
                {SHOWCASE_CARDS.map((card, idx) => (
                  <div key={card.id} className={`fan-slot fan-slot-${idx}`}>
                    <NeapolitanCard card={card} size="md" />
                  </div>
                ))}
              </div>
              <div className="hero-felt-caption">
                <span>Denari · Coppe · Spade · Bastoni</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="workbench-grid">
        <div className="paper-panel play-panel">
          <div className="panel-header">
            <div>
              <span className="kicker">INGRESSO AL TAVOLO</span>
              <h2>Siediti a giocare</h2>
            </div>
            <div className="mode-tabs" role="tablist" aria-label="Modalità di ingresso">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'create'}
                className={`mode-tab ${tab === 'create' ? 'is-active' : ''}`}
                onClick={() => {
                  setTab('create')
                  onClearNotice()
                }}
              >
                <Plus size={14} /> Apri tavolo
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'join'}
                className={`mode-tab ${tab === 'join' ? 'is-active' : ''}`}
                onClick={() => {
                  setTab('join')
                  onClearNotice()
                }}
              >
                <KeyRound size={14} /> Ho un codice
              </button>
            </div>
          </div>

          <div className="form-stack">
            <div className="field-group">
              <label className="field-label" htmlFor="lobby-player-name">
                Il tuo nome al tavolo
              </label>
              <input
                id="lobby-player-name"
                className="text-input"
                value={playerName}
                onChange={(e) => onChangeName(e.target.value.slice(0, 18))}
                maxLength={18}
                placeholder="Es. Peppe, Ciro, Maria…"
              />
            </div>

            {tab === 'create' ? (
              <>
                <div className="field-row">
                  <div className="field-group">
                    <label className="field-label" htmlFor="room-name">
                      Nome del tavolo
                    </label>
                    <input
                      id="room-name"
                      className="text-input"
                      value={roomName}
                      onChange={(e) => setRoomName(e.target.value.slice(0, 32))}
                      maxLength={32}
                      placeholder="Tavolo del Circolo"
                    />
                  </div>

                  <div className="field-group seats-group">
                    <span className="field-label">Posti al tavolo (min 4, max 10)</span>
                    <div className="seat-selector" role="group" aria-label="Numero di giocatori">
                      {[4, 5, 6, 7, 8, 9, 10].map((n) => (
                        <button
                          key={n}
                          type="button"
                          className={`seat-opt ${maxPlayers === n ? 'is-active' : ''}`}
                          onClick={() => setMaxPlayers(n)}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="visibility-switch" role="group" aria-label="Visibilità tavolo">
                  <button
                    type="button"
                    className={`vis-opt ${!isPrivate ? 'is-active' : ''}`}
                    onClick={() => setIsPrivate(false)}
                  >
                    <Users size={15} />
                    <span>
                      <b>Tavolo pubblico</b>
                      <small>Visibile nella lista a destra</small>
                    </span>
                  </button>
                  <button
                    type="button"
                    className={`vis-opt ${isPrivate ? 'is-active' : ''}`}
                    onClick={() => setIsPrivate(true)}
                  >
                    <Lock size={15} />
                    <span>
                      <b>Tavolo privato</b>
                      <small>Solo chi ha il codice entra</small>
                    </span>
                  </button>
                </div>

                <button
                  type="button"
                  className="btn btn-primary btn-full"
                  disabled={!connected}
                  onClick={() => onCreateRoom({ name: roomName, maxPlayers, isPrivate })}
                >
                  <Plus size={16} /> Apri il tavolo e invita gli amici
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-full"
                  disabled={!connected}
                  onClick={onStartPractice}
                >
                  <Bot size={16} /> Oppure allenati subito (tu + 4 bot)
                </button>
              </>
            ) : (
              <form
                className="join-form"
                onSubmit={(e) => {
                  e.preventDefault()
                  onJoinRoom(joinCode)
                }}
              >
                <div className="field-group">
                  <label className="field-label" htmlFor="join-code-input">
                    Codice tavolo (5 caratteri)
                  </label>
                  <input
                    id="join-code-input"
                    className="text-input code-field"
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5))}
                    maxLength={5}
                    placeholder="NAP42"
                  />
                </div>
                <button
                  type="submit"
                  className="btn btn-primary btn-full"
                  disabled={!connected || joinCode.length < 5}
                >
                  Entra al tavolo <ArrowRight size={16} />
                </button>
              </form>
            )}

            {notice && (
              <p className="inline-notice" role="status">
                {notice}
              </p>
            )}
          </div>
        </div>

        <div className="paper-panel rooms-panel">
          <div className="panel-header">
            <div>
              <span className="kicker">PARTITE APERTE</span>
              <h2>Tavoli pubblici</h2>
            </div>
            <button
              type="button"
              className="btn-icon"
              onClick={onRefreshRooms}
              title="Aggiorna elenco tavoli"
              aria-label="Aggiorna elenco tavoli"
            >
              <RefreshCw size={15} />
            </button>
          </div>

          {publicRooms.length > 0 ? (
            <div className="rooms-list">
              {publicRooms.map((r) => (
                <div key={r.code} className="room-item">
                  <div className="room-item-main">
                    <div className="room-item-title">
                      <strong>{r.name}</strong>
                      <span className="room-code-tag">{r.code}</span>
                    </div>
                    <small>Host: {r.host}</small>
                  </div>

                  <div className="room-item-seats" aria-label={`${r.players} su ${r.maxPlayers} posti occupati`}>
                    <div className="seat-pips">
                      {Array.from({ length: r.maxPlayers }).map((_, i) => (
                        <span key={i} className={`seat-pip ${i < r.players ? 'is-taken' : ''}`} />
                      ))}
                    </div>
                    <span>
                      {r.players}/{r.maxPlayers}
                    </span>
                  </div>

                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={r.players >= r.maxPlayers || !connected}
                    onClick={() => onJoinRoom(r.code)}
                  >
                    Siediti <ArrowRight size={14} />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-state">
              <div className="empty-suits" aria-hidden="true">
                <SuitMark suit="coppe" />
                <SuitMark suit="spade" />
              </div>
              <strong>Nessun tavolo pubblico in attesa</strong>
              <p>Apri il primo tavolo qui a fianco e aspetta che arrivino altri giocatori.</p>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setTab('create')
                  setIsPrivate(false)
                }}
              >
                Prepara un tavolo pubblico
              </button>
            </div>
          )}
        </div>
      </section>

      <section className="howto-band">
        <div className="howto-steps">
          <div className="section-title-block">
            <span className="kicker">REGOLE IN 30 SECONDI</span>
            <h3>Come si svolge una mano</h3>
          </div>

          <div className="steps-grid">
            <article className="step-card">
              <span className="step-num">01</span>
              <h4>Tre carte a testa</h4>
              <p>Ogni giocatore riceve 3 carte coperte dal mazzo napoletano da 40. Il banco parte vuoto.</p>
            </article>
            <article className="step-card">
              <span className="step-num">02</span>
              <h4>Passa, pesca dal mazzo o resta</h4>
              <p>
                Passi una carta a sinistra (se sei l’unico a cambiare, scarti e peschi dal mazzo)
                oppure dichiari <strong>«Resto»</strong>. Chi vince una mano resta libero di
                cambiare idea anche dopo aver tenuto!
              </p>
            </article>
            <article className="step-card">
              <span className="step-num">03</span>
              <h4>Tre sul banco e ultimo giro</h4>
              <p>
                Si scoprono 3 carte sul banco, più un <strong>4° giro finale</strong> a banco pieno
                prima dello showdown in senso orario.
              </p>
            </article>
          </div>
        </div>
      </section>

      <section className="combinations-band">
        <div className="combinations-head">
          <div>
            <span className="kicker">LA SCALA DEI PUNTI</span>
            <h3>Le combinazioni</h3>
          </div>
          <p>
            Si assegna solo il punteggio della combinazione migliore. Nessun pareggio: a parità vince
            il seme più forte (<strong>Denari &gt; Spade &gt; Coppe &gt; Bastoni</strong>). Il primo
            a 25 punti vince.
          </p>
        </div>

        <div className="combinations-grid">
          {RULES.map((rule) => (
            <div key={rule.name} className="combo-row">
              <div className="combo-info">
                <strong>{rule.name}</strong>
                <span>{rule.desc}</span>
              </div>
              <span className="combo-pts">+{rule.points}</span>
            </div>
          ))}
        </div>
      </section>

      <footer className="site-footer">
        <span>DOPPIO TRIS</span>
        <span>·</span>
        <span>MAZZO NAPOLETANO DA 40 CARTE</span>
        <span>·</span>
        <span>PARTITE IN TEMPO REALE</span>
      </footer>
    </div>
  )
}
