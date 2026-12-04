export const SUITS = ['denara', 'spade', 'coppe', 'bastoni']

export const SUIT_POWER = {
  denara: 4,
  spade: 3,
  coppe: 2,
  bastoni: 1,
}

export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10']

export const RANK_POWER = {
  '2': 2,
  '3': 3,
  '4': 4,
  '5': 5,
  '6': 6,
  '7': 7,
  '8': 8,
  '9': 9,
  '10': 10,
  A: 11,
}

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

function sortByRankThenSuitDesc(cards) {
  return [...cards].sort((a, b) => {
    const rankDiff = (RANK_POWER[b.rank] || 0) - (RANK_POWER[a.rank] || 0)
    if (rankDiff !== 0) return rankDiff
    return (SUIT_POWER[b.suit] || 0) - (SUIT_POWER[a.suit] || 0)
  })
}

function compareCardLists(listA, listB) {
  const a = sortByRankThenSuitDesc(listA)
  const b = sortByRankThenSuitDesc(listB)
  const len = Math.max(a.length, b.length)
  for (let i = 0; i < len; i++) {
    const ca = a[i]
    const cb = b[i]
    if (!ca && !cb) return 0
    if (!ca) return 1
    if (!cb) return -1
    const rankDiff = (RANK_POWER[cb.rank] || 0) - (RANK_POWER[ca.rank] || 0)
    if (rankDiff !== 0) return rankDiff
    const suitDiff = (SUIT_POWER[cb.suit] || 0) - (SUIT_POWER[ca.suit] || 0)
    if (suitDiff !== 0) return suitDiff
  }
  return 0
}

function compareNumberArrays(arrA, arrB) {
  const len = Math.max(arrA.length, arrB.length)
  for (let i = 0; i < len; i++) {
    const diff = (arrB[i] || 0) - (arrA[i] || 0)
    if (diff !== 0) return diff
  }
  return 0
}

function bestStraightInfo(cards, length) {
  const byIdx = new Map()
  for (const c of cards) {
    const idx = RANKS.indexOf(c.rank)
    if (idx < 0) continue
    // Allow Ace ('A') to serve both as low card (A-2-3-4) and high card above Re (8-9-10-A)
    const positions = c.rank === 'A' ? [idx, RANKS.length] : [idx]
    for (const pos of positions) {
      const existing = byIdx.get(pos)
      if (!existing || (SUIT_POWER[c.suit] || 0) > (SUIT_POWER[existing.suit] || 0)) {
        byIdx.set(pos, c)
      }
    }
  }
  const indices = [...byIdx.keys()].sort((a, b) => a - b)
  let best = null
  for (let i = 0; i + length <= indices.length; i++) {
    const slice = indices.slice(i, i + length)
    if (slice.every((x, j) => x === slice[0] + j)) {
      const candidateCards = slice.map((idx) => byIdx.get(idx))
      const topIdx = slice[slice.length - 1]
      if (
        !best ||
        topIdx > best.topIdx ||
        (topIdx === best.topIdx && compareCardLists(candidateCards, best.cards) < 0)
      ) {
        best = { topIdx, cards: candidateCards }
      }
    }
  }
  return best
}

function sortRankGroupsByStrength(byRank) {
  return Object.values(byRank).sort((gA, gB) => {
    if (gB.length !== gA.length) return gB.length - gA.length
    const rankDiff = (RANK_POWER[gB[0].rank] || 0) - (RANK_POWER[gA[0].rank] || 0)
    if (rankDiff !== 0) return rankDiff
    const suitA = Math.max(...gA.map((c) => SUIT_POWER[c.suit] || 0))
    const suitB = Math.max(...gB.map((c) => SUIT_POWER[c.suit] || 0))
    return suitB - suitA
  })
}

export function rankHand(cards) {
  if (!cards || cards.length === 0) {
    return { value: 0, title: 'Carta alta', rankKey: [], comboCards: [] }
  }

  const byRank = cards.reduce((acc, c) => {
    ;(acc[c.rank] ||= []).push(c)
    return acc
  }, {})
  const rankGroups = sortRankGroupsByStrength(byRank)

  // SUITS is ordered strongest-to-weakest: denara > spade > coppe > bastoni
  const suitGroups = SUITS.map((s) => cards.filter((c) => c.suit === s))

  const royalGroup = suitGroups.find((group) => {
    const ranksInSuit = new Set(group.map((c) => c.rank))
    return ['A', '10', '9', '8'].every((r) => ranksInSuit.has(r))
  })

  const suitFiguresGroup = suitGroups.find((group) => {
    const ranksInSuit = new Set(group.map((c) => c.rank))
    return ['8', '9', '10'].every((r) => ranksInSuit.has(r))
  })

  const straightFlushInfos = suitGroups
    .filter((g) => g.length >= 4)
    .map((g) => ({ suit: g[0].suit, info: bestStraightInfo(g, 4) }))
    .filter((x) => Boolean(x.info))
    .sort((a, b) => {
      const topDiff = b.info.topIdx - a.info.topIdx
      if (topDiff !== 0) return topDiff
      return (SUIT_POWER[b.suit] || 0) - (SUIT_POWER[a.suit] || 0)
    })

  const flushCandidates = suitGroups
    .filter((g) => g.length >= 4)
    .map((g) => sortByRankThenSuitDesc(g).slice(0, 4))
    .sort((a, b) => compareCardLists(a, b))

  const anyStraight = bestStraightInfo(cards, 4)

  if (rankGroups[0]?.length >= 6) {
    const r = RANK_POWER[rankGroups[0][0].rank] || 0
    return { value: 25, title: 'Doppio tris', rankKey: [r, r], comboCards: rankGroups[0].slice(0, 6) }
  }
  if (rankGroups[0]?.length >= 3 && rankGroups[1]?.length >= 3) {
    const r1 = RANK_POWER[rankGroups[0][0].rank] || 0
    const r2 = RANK_POWER[rankGroups[1][0].rank] || 0
    return {
      value: 25,
      title: 'Doppio tris',
      rankKey: [r1, r2],
      comboCards: [...rankGroups[0].slice(0, 3), ...rankGroups[1].slice(0, 3)],
    }
  }
  if (royalGroup) {
    return {
      value: 20,
      title: 'Scala reale',
      rankKey: [],
      comboCards: royalGroup.filter((c) => ['A', '10', '9', '8'].includes(c.rank)),
    }
  }
  if (rankGroups[0]?.length >= 4) {
    return {
      value: 16,
      title: 'Poker',
      rankKey: [RANK_POWER[rankGroups[0][0].rank] || 0],
      comboCards: rankGroups[0].slice(0, 4),
    }
  }
  if (straightFlushInfos.length > 0) {
    const bestSF = straightFlushInfos[0].info
    return {
      value: 13,
      title: 'Scala colore',
      rankKey: [bestSF.topIdx],
      comboCards: bestSF.cards,
    }
  }
  if (suitFiguresGroup) {
    return {
      value: 10,
      title: 'Figure colore',
      rankKey: [],
      comboCards: suitFiguresGroup.filter((c) => ['8', '9', '10'].includes(c.rank)),
    }
  }
  if (rankGroups[0]?.length >= 3 && rankGroups[1]?.length >= 2) {
    const rTris = RANK_POWER[rankGroups[0][0].rank] || 0
    const rPair = RANK_POWER[rankGroups[1][0].rank] || 0
    return {
      value: 8,
      title: 'Full',
      rankKey: [rTris, rPair],
      comboCards: [...rankGroups[0].slice(0, 3), ...rankGroups[1].slice(0, 2)],
    }
  }
  if (rankGroups[0]?.length >= 3) {
    return {
      value: 6,
      title: 'Tris',
      rankKey: [RANK_POWER[rankGroups[0][0].rank] || 0],
      comboCards: rankGroups[0].slice(0, 3),
    }
  }
  if (flushCandidates.length > 0) {
    const bestFlush = flushCandidates[0]
    return {
      value: 5,
      title: 'Colore',
      rankKey: bestFlush.map((c) => RANK_POWER[c.rank] || 0),
      comboCards: bestFlush,
    }
  }
  if (anyStraight) {
    return {
      value: 4,
      title: 'Scala',
      rankKey: [anyStraight.topIdx],
      comboCards: anyStraight.cards,
    }
  }
  if (rankGroups[0]?.length >= 2 && rankGroups[1]?.length >= 2) {
    const r1 = RANK_POWER[rankGroups[0][0].rank] || 0
    const r2 = RANK_POWER[rankGroups[1][0].rank] || 0
    return {
      value: 2,
      title: 'Doppia coppia',
      rankKey: [r1, r2],
      comboCards: [...rankGroups[0].slice(0, 2), ...rankGroups[1].slice(0, 2)],
    }
  }
  if (rankGroups[0]?.length >= 2) {
    return {
      value: 1,
      title: 'Coppia',
      rankKey: [RANK_POWER[rankGroups[0][0].rank] || 0],
      comboCards: rankGroups[0].slice(0, 2),
    }
  }

  const high = sortByRankThenSuitDesc(cards).slice(0, 1)
  return {
    value: 0,
    title: 'Carta alta',
    rankKey: high.map((c) => RANK_POWER[c.rank] || 0),
    comboCards: high,
  }
}

/**
 * Compares two showdown results with strict tie-breaking:
 * 1) Combination value (25 -> 0)
 * 2) Combination rank strength (e.g. Tris di Re > Tris di Cavalli, Coppia di Re > Coppia di 7)
 * 3) Suit strength (denara > spade > coppe > bastoni) of player's own cards in the combo, then full combo
 * 4) Full personal 3-card hand ordered by rank strength then suit strength (no ties possible)
 * Returns < 0 if A beats B, > 0 if B beats A.
 */
export function compareShowdownResults(a, b) {
  if (b.value !== a.value) return b.value - a.value

  const rankDiff = compareNumberArrays(a.rankKey || [], b.rankKey || [])
  if (rankDiff !== 0) return rankDiff

  const aComboIds = new Set((a.comboCards || []).map((c) => c.id))
  const bComboIds = new Set((b.comboCards || []).map((c) => c.id))
  const aPersonalCombo = (a.hand || []).filter((c) => aComboIds.has(c.id))
  const bPersonalCombo = (b.hand || []).filter((c) => bComboIds.has(c.id))

  const personalComboDiff = compareCardLists(aPersonalCombo, bPersonalCombo)
  if (personalComboDiff !== 0) return personalComboDiff

  const fullComboDiff = compareCardLists(a.comboCards || [], b.comboCards || [])
  if (fullComboDiff !== 0) return fullComboDiff

  return compareCardLists(a.hand || [], b.hand || [])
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

  let bestIdx = 0
  let bestScore = -1
  for (let discardIdx = 0; discardIdx < hand.length; discardIdx++) {
    const kept = hand.filter((_, idx) => idx !== discardIdx)
    const combined = [...kept, ...board]
    const base = rankHand(combined).value * 10
    const sameSuitBonus = kept[0]?.suit === kept[1]?.suit ? 4 : 0
    const sameRankBonus = kept[0]?.rank === kept[1]?.rank ? 6 : 0
    const suitPowerBonus = kept.reduce((s, c) => s + (SUIT_POWER[c.suit] || 0) * 0.4, 0)
    const royalBonus = kept.filter((c) => ['A', '10', '9', '8'].includes(c.rank)).length * 1.5
    const score = base + sameSuitBonus + sameRankBonus + suitPowerBonus + royalBonus
    if (score > bestScore) {
      bestScore = score
      bestIdx = discardIdx
    }
  }

  return { type: 'pass', cardIndex: bestIdx }
}
