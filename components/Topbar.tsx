'use client'

import { useState } from 'react'
import { Check, Pencil } from 'lucide-react'
import { SuitMark } from './SuitMark'

export function Topbar({
  connected,
  playerName,
  onChangeName,
  onGoHome,
  inRoom,
}: {
  connected: boolean
  playerName: string
  onChangeName: (name: string) => void
  onGoHome: () => void
  inRoom: boolean
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(playerName)

  const openEditor = () => {
    setDraft(playerName)
    setEditing(true)
  }

  const commitName = () => {
    onChangeName(draft.trim().slice(0, 18))
    setEditing(false)
  }

  return (
    <header className="topbar">
      <a
        className="brand"
        href="#home"
        onClick={(e) => {
          e.preventDefault()
          if (inRoom) onGoHome()
        }}
      >
        <span className="brand-emblem" aria-hidden="true">
          <SuitMark suit="denara" />
        </span>
        <span className="brand-text">
          <strong>DOPPIO TRIS</strong>
          <small>CARTE NAPOLETANE · CIRCOLO ONLINE</small>
        </span>
      </a>

      <div className="topbar-right">
        <div className={`connection-pill ${connected ? 'is-online' : ''}`} title="Stato connessione">
          <span className="status-dot" />
          <span>{connected ? 'Connesso' : 'Connessione…'}</span>
        </div>

        {editing ? (
          <form
            className="name-editor"
            onSubmit={(e) => {
              e.preventDefault()
              commitName()
            }}
          >
            <input
              autoFocus
              className="name-editor-input"
              value={draft}
              onChange={(e) => setDraft(e.target.value.slice(0, 18))}
              maxLength={18}
              placeholder="Il tuo nome"
              aria-label="Modifica nome giocatore"
              onBlur={commitName}
            />
            <button type="submit" className="name-editor-save" aria-label="Salva nome">
              <Check size={14} />
            </button>
          </form>
        ) : (
          <button
            type="button"
            className="player-chip"
            onClick={openEditor}
            title="Cambia il tuo nome"
          >
            <span className="player-chip-avatar">
              {(playerName.trim() || 'G').slice(0, 1).toUpperCase()}
            </span>
            <span className="player-chip-name">{playerName.trim() || 'Ospite'}</span>
            <Pencil size={12} className="player-chip-edit" />
          </button>
        )}
      </div>
    </header>
  )
}
