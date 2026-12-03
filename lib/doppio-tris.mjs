export const SUITS = ['denara', 'spade', 'coppe', 'bastoni']

export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10']

export const SUIT_NAMES = {
  denara: 'Denari',
  spade: 'Spade',
  coppe: 'Coppe',
  bastoni: 'Bastoni',
}

export const RANK_NAMES = {
  A: 'Asso',
  '2': 'Due',
  '3': 'Tre',
  '4': 'Quattro',
  '5': 'Cinque',
  '6': 'Sei',
  '7': 'Sette',
  '8': 'Donna',
  '9': 'Cavallo',
  '10': 'Re',
}

export const RULES = [
  { name: 'Doppio tris', points: 25, desc: 'Due combinazioni da tre carte uguali (es. tre 7 e tre Re).' },
  { name: 'Scala reale', points: 20, desc: 'Asso, Re (10), Cavallo (9) e Donna (8) dello stesso seme.' },
  { name: 'Poker', points: 16, desc: 'Tutte e quattro le carte dello stesso valore.' },
  { name: 'Scala colore', points: 13, desc: 'Quattro carte consecutive dello stesso seme.' },
  { name: 'Figure colore', points: 10, desc: 'Donna (8), Cavallo (9) e Re (10) dello stesso seme.' },
  { name: 'Full', points: 8, desc: 'Un tris e una coppia.' },
  { name: 'Tris', points: 6, desc: 'Tre carte dello stesso valore.' },
  { name: 'Colore', points: 5, desc: 'Almeno quattro carte dello stesso seme.' },
  { name: 'Scala', points: 4, desc: 'Quattro carte di valore consecutivo.' },
  { name: 'Doppia coppia', points: 2, desc: 'Due coppie di valore diverso.' },
  { name: 'Coppia', points: 1, desc: 'Due carte dello stesso valore.' },
]

function hasStraight(cards, length) {
  const vals = [...new Set(cards.map((c) => RANKS.indexOf(c.rank)))].sort((a, b) => a - b)
  return vals.some((v, i) => i + length <= vals.length && vals.slice(i, i + length).every((x, j) => x === v + j))
}

export function rankHand(cards) {
  if (!cards || cards.length === 0) return { value: 0, title: 'Carta alta' }

  const byRank = cards.reduce((acc, c) => {
    ;(acc[c.rank] ||= []).push(c)
    return acc
  }, {})
  const groups = Object.values(byRank)
    .map((g) => g.length)
    .sort((a, b) => b - a)

  const suitGroups = SUITS.map((s) => cards.filter((c) => c.suit === s))

  const hasRoyal = suitGroups.some((group) => {
    const ranksInSuit = new Set(group.map((c) => c.rank))
    return ['A', '10', '9', '8'].every((r) => ranksInSuit.has(r))
  })

  const hasSuitFigures = suitGroups.some((group) => {
    const ranksInSuit = new Set(group.map((c) => c.rank))
    return ['8', '9', '10'].every((r) => ranksInSuit.has(r))
  })

  if (groups[0] >= 6 || (groups[0] >= 3 && groups[1] >= 3)) return { value: 25, title: 'Doppio tris' }
  if (hasRoyal) return { value: 20, title: 'Scala reale' }
  if (groups[0] >= 4) return { value: 16, title: 'Poker' }
  if (suitGroups.some((g) => g.length >= 4 && hasStraight(g, 4))) return { value: 13, title: 'Scala colore' }
  if (hasSuitFigures) return { value: 10, title: 'Figure colore' }
  if (groups[0] >= 3 && groups[1] >= 2) return { value: 8, title: 'Full' }
  if (groups[0] >= 3) return { value: 6, title: 'Tris' }
  if (suitGroups.some((g) => g.length >= 4)) return { value: 5, title: 'Colore' }
  if (hasStraight(cards, 4)) return { value: 4, title: 'Scala' }
  if (groups[0] >= 2 && groups[1] >= 2) return { value: 2, title: 'Doppia coppia' }
  if (groups[0] >= 2) return { value: 1, title: 'Coppia' }

  return { value: 0, title: 'Carta alta' }
}

/**
 * Picks a sensible hold/pass decision for a practice bot.
 */
export function chooseBotAction(hand, board, locked, round) {
  if (locked || !hand || hand.length === 0) return { type: 'hold' }

  const current = rankHand([...hand, ...board])
  if (current.value >= 10) return { type: 'hold' }
  if (current.value >= 6 && round >= 2) return { type: 'hold' }
  if (current.value >= 5 && round >= 3) return { type: 'hold' }
  if (round >= 4 && current.value >= 2) return { type: 'hold' }

  // Evaluate keeping each 2-card subset + board to find weakest card to pass
  let bestIdx = 0
  let bestScore = -1
  for (let discardIdx = 0; discardIdx < hand.length; discardIdx++) {
    const kept = hand.filter((_, idx) => idx !== discardIdx)
    const combined = [...kept, ...board]
    const base = rankHand(combined).value * 10
    const sameSuitBonus = kept[0]?.suit === kept[1]?.suit ? 4 : 0
    const sameRankBonus = kept[0]?.rank === kept[1]?.rank ? 6 : 0
    const royalBonus = kept.filter((c) => ['A', '10', '9', '8'].includes(c.rank)).length * 1.5
    const score = base + sameSuitBonus + sameRankBonus + royalBonus
    if (score > bestScore) {
      bestScore = score
      bestIdx = discardIdx
    }
  }

  return { type: 'pass', cardIndex: bestIdx }
}
