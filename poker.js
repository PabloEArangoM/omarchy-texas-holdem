/*
 * Motor de Texas Hold'em: baraja, evaluador, apuestas, botes y bots.
 * Script clásico sin dependencias: lo importa QML y también Node (tests).
 *
 * Una carta es un entero 0..51: valor = carta >> 2 (0 = 2 … 12 = as),
 * palo = carta & 3 (0 picas, 1 corazones, 2 diamantes, 3 tréboles).
 * El asiento 0 es la persona; los bots (1..3) tienen fichas ilimitadas y
 * solo se anota cuánto llevan ganado o perdido en `net`.
 */

var HUMAN = 0
var MAX_BOT_RAISES = 4
var SIMULATIONS = 150

// edge*: ventaja mínima para subir (antes y después del flop).
// limp: ventaja mínima para igualar solo la ciega. margin: exigencia al igualar.
// press: probabilidad de apostar con nada, pareja, doble pareja y trío o mejor.
// size: multiplica el tamaño de sus apuestas.
// Cuanto más negativos limp y margin, menos se retira el bot.
var PROFILES = [
  null,
  { key: "tight", edgePre: 0.2, edgePost: 0.52, limp: -0.03, margin: 0, bluff: 0.04, size: 0.8,
    press: [0, 0.3, 0.6, 0.8] },
  { key: "aggressive", edgePre: 0.1, edgePost: 0.32, limp: -0.12, margin: -0.12, bluff: 0.2, size: 1.2,
    press: [0, 0.65, 0.85, 0.95] },
  { key: "balanced", edgePre: 0.15, edgePost: 0.42, limp: -0.09, margin: -0.08, bluff: 0.1, size: 1,
    press: [0, 0.45, 0.75, 0.9] }
]

function shuffledDeck(rng) {
  var deck = []
  for (var c = 0; c < 52; c++) deck.push(c)
  for (var i = 51; i > 0; i--) {
    var j = Math.floor(rng() * (i + 1))
    var t = deck[i]; deck[i] = deck[j]; deck[j] = t
  }
  return deck
}

// ------------------------------------------------------------- evaluador

function straightHigh(mask) {
  for (var high = 12; high >= 4; high--)
    if (((mask >> (high - 4)) & 31) === 31) return high
  // As bajo: A-2-3-4-5
  return (mask & 0x100F) === 0x100F ? 3 : -1
}

// Puntuación comparable de la mejor jugada de 5 entre 2 y 7 cartas.
// Categoría = puntuación >> 20; debajo, cinco desempates de 4 bits.
function evaluate(cards) {
  var counts = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
  var suitCount = [0, 0, 0, 0]
  var suitMask = [0, 0, 0, 0]
  var mask = 0
  var i, r
  for (i = 0; i < cards.length; i++) {
    r = cards[i] >> 2
    var s = cards[i] & 3
    counts[r]++
    suitCount[s]++
    suitMask[s] |= 1 << r
    mask |= 1 << r
  }

  var flush = -1
  for (i = 0; i < 4; i++) if (suitCount[i] >= 5) flush = i
  if (flush >= 0) {
    var sf = straightHigh(suitMask[flush])
    if (sf >= 0) return (8 << 20) | (sf << 16)
  }

  var quad = -1, trip = -1, pair = -1, pair2 = -1
  for (r = 12; r >= 0; r--) {
    if (counts[r] === 4) { if (quad < 0) quad = r }
    else if (counts[r] === 3 && trip < 0) trip = r
    else if (counts[r] >= 2) { if (pair < 0) pair = r; else if (pair2 < 0) pair2 = r }
  }

  if (quad >= 0) return (7 << 20) | (quad << 16) | kickers(mask & ~(1 << quad), 1, 12)
  if (trip >= 0 && pair >= 0) return (6 << 20) | (trip << 16) | (pair << 12)
  if (flush >= 0) return (5 << 20) | kickers(suitMask[flush], 5, 16)
  var st = straightHigh(mask)
  if (st >= 0) return (4 << 20) | (st << 16)
  if (trip >= 0) return (3 << 20) | (trip << 16) | kickers(mask & ~(1 << trip), 2, 12)
  if (pair2 >= 0)
    return (2 << 20) | (pair << 16) | (pair2 << 12) | kickers(mask & ~(1 << pair) & ~(1 << pair2), 1, 8)
  if (pair >= 0) return (1 << 20) | (pair << 16) | kickers(mask & ~(1 << pair), 3, 12)
  return kickers(mask, 5, 16)
}

function kickers(mask, count, shift) {
  var out = 0
  for (var r = 12; r >= 0 && count > 0; r--) {
    if (mask & (1 << r)) {
      out |= r << shift
      shift -= 4
      count--
    }
  }
  return out
}

// 0 carta alta … 8 escalera de color, 9 escalera real.
function category(score) {
  var c = score >> 20
  return c === 8 && ((score >> 16) & 15) === 12 ? 9 : c
}

// --------------------------------------------------------------- partida

function newGame(start, rng) {
  var bb = Math.max(2, Math.round(start / 100))
  var g = {
    rng: rng || Math.random,
    start: start, recharges: 0, hands: 0,
    bb: bb, sb: Math.max(1, Math.floor(bb / 2)),
    dealer: -1, players: [], phase: "over", stage: 0,
    board: [], deck: [], turn: -1, currentBet: 0, minRaise: bb, raises: 0,
    handStart: start, result: null
  }
  for (var i = 0; i < 4; i++)
    g.players.push({ stack: i === HUMAN ? start : 0, net: 0, cards: [], bet: 0, total: 0,
      folded: false, allIn: false, acted: false, last: null })
  g.dealer = Math.floor(g.rng() * 4)
  return g
}

function recharge(g) {
  if (g.phase !== "over" || g.players[HUMAN].stack > 0) return false
  g.players[HUMAN].stack = g.start
  g.handStart = g.start
  g.recharges++
  return true
}

function startHand(g) {
  if (g.phase !== "over" || g.players[HUMAN].stack <= 0) return false
  g.handStart = g.players[HUMAN].stack
  g.hands++
  g.dealer = (g.dealer + 1) % 4
  g.deck = shuffledDeck(g.rng)
  g.board = []
  g.stage = 0
  g.result = null
  for (var i = 0; i < 4; i++) {
    var p = g.players[i]
    p.cards = [g.deck.pop(), g.deck.pop()]
    p.bet = 0; p.total = 0
    p.folded = false; p.allIn = false; p.acted = false; p.last = null
  }
  put(g, (g.dealer + 1) % 4, g.sb)
  g.players[(g.dealer + 1) % 4].last = { type: "sb", amount: g.players[(g.dealer + 1) % 4].bet }
  put(g, (g.dealer + 2) % 4, g.bb)
  g.players[(g.dealer + 2) % 4].last = { type: "bb", amount: g.players[(g.dealer + 2) % 4].bet }
  g.currentBet = g.bb
  g.minRaise = g.bb
  g.raises = 0
  g.phase = "betting"
  nextTurn(g, (g.dealer + 3) % 4)
  return true
}

function put(g, seat, amount) {
  var p = g.players[seat]
  if (seat === HUMAN) {
    amount = Math.min(amount, p.stack)
    p.stack -= amount
    if (p.stack === 0) p.allIn = true
  } else {
    p.net -= amount
  }
  p.bet += amount
  p.total += amount
  return amount
}

function pot(g) {
  var sum = 0
  for (var i = 0; i < 4; i++) sum += g.players[i].total
  return sum
}

function alive(g) {
  var out = []
  for (var i = 0; i < 4; i++) if (!g.players[i].folded) out.push(i)
  return out
}

function nextTurn(g, from) {
  if (alive(g).length === 1) { finish(g); return }
  for (var k = 0; k < 4; k++) {
    var seat = (from + k) % 4
    var p = g.players[seat]
    if (!p.folded && !p.allIn && (!p.acted || p.bet < g.currentBet)) {
      g.turn = seat
      return
    }
  }
  g.turn = -1
  g.phase = "dealing"
}

// Destapa la calle siguiente, o resuelve la mano después del river.
function deal(g) {
  if (g.phase !== "dealing") return false
  if (g.stage === 3) { finish(g); return true }
  g.stage++
  g.deck.pop()
  var count = g.stage === 1 ? 3 : 1
  while (count-- > 0) g.board.push(g.deck.pop())
  g.currentBet = 0
  g.minRaise = g.bb
  g.raises = 0
  for (var i = 0; i < 4; i++) {
    var p = g.players[i]
    p.bet = 0
    p.acted = false
    if (!p.folded) p.last = null
  }
  // Sin la persona en juego no hay más apuestas: solo se destapan cartas.
  var me = g.players[HUMAN]
  if (me.folded || me.allIn) return true
  g.phase = "betting"
  nextTurn(g, (g.dealer + 1) % 4)
  return true
}

// Opciones de la persona o del bot de turno. `minTo`/`maxTo`: apuesta total.
function options(g, seat) {
  var p = g.players[seat]
  var human = seat === HUMAN
  var owed = Math.max(0, g.currentBet - p.bet)
  var maxTo = human ? p.bet + p.stack : Infinity
  // Una subida incompleta (all-in corto) no permite volver a subir.
  var canRaise = maxTo > g.currentBet && !p.acted
  if (!human) {
    var me = g.players[HUMAN]
    canRaise = canRaise && !me.folded && !me.allIn && g.raises < MAX_BOT_RAISES
      && me.bet + me.stack > g.currentBet
  }
  return {
    toCall: human ? Math.min(owed, p.stack) : owed,
    canRaise: canRaise,
    minTo: Math.min(g.currentBet + g.minRaise, maxTo),
    maxTo: maxTo
  }
}

// type: "fold" | "call" (también pasar) | "raise" (amount = apuesta total)
function act(g, type, amount) {
  if (g.phase !== "betting" || g.turn < 0) return false
  var seat = g.turn
  var p = g.players[seat]
  var o = options(g, seat)

  if (type === "raise" && o.canRaise) {
    var to = Math.max(o.minTo, Math.min(o.maxTo, Math.floor(Number(amount) || 0)))
    var opening = g.currentBet === 0
    var increase = to - g.currentBet
    put(g, seat, to - p.bet)
    g.currentBet = to
    g.raises++
    if (increase >= g.minRaise) {
      g.minRaise = increase
      for (var i = 0; i < 4; i++) g.players[i].acted = false
    }
    p.last = { type: p.allIn ? "allin" : (opening ? "bet" : "raise"), amount: to }
  } else if (type === "call") {
    var paid = put(g, seat, o.toCall)
    p.last = { type: paid === 0 ? "check" : (p.allIn ? "allin" : "call"), amount: p.allIn ? p.bet : paid }
  } else if (type === "fold") {
    p.folded = true
    p.last = { type: "fold", amount: 0 }
  } else {
    return false
  }
  p.acted = true
  nextTurn(g, (seat + 1) % 4)
  return true
}

function pay(g, seat, amount) {
  if (seat === HUMAN) g.players[seat].stack += amount
  else g.players[seat].net += amount
}

// Devuelve la parte de la apuesta más alta que nadie igualó.
function refundUncalled(g) {
  var top = 0, second = 0, owner = -1
  for (var i = 0; i < 4; i++) {
    var t = g.players[i].total
    if (t > top) { second = top; top = t; owner = i }
    else if (t > second) second = t
  }
  if (owner >= 0 && top > second) {
    pay(g, owner, top - second)
    g.players[owner].total = second
  }
}

function finish(g) {
  refundUncalled(g)
  var live = alive(g)
  var showdown = live.length > 1
  var scores = [0, 0, 0, 0]
  var won = [0, 0, 0, 0]
  var i
  if (showdown)
    for (i = 0; i < live.length; i++)
      scores[live[i]] = evaluate(g.players[live[i]].cards.concat(g.board))

  var levels = []
  for (i = 0; i < live.length; i++) {
    var level = g.players[live[i]].total
    if (levels.indexOf(level) < 0) levels.push(level)
  }
  levels.sort(function(a, b) { return a - b })

  var previous = 0
  for (var l = 0; l < levels.length; l++) {
    // El último bote recoge también lo que hubiera puesto de más quien se retiró.
    var cap = l === levels.length - 1 ? Infinity : levels[l]
    var amount = 0
    for (i = 0; i < 4; i++)
      amount += Math.max(0, Math.min(g.players[i].total, cap) - previous)
    var best = -1
    var winners = []
    // Desde la izquierda del repartidor: así la ficha sobrante va al primero.
    for (var k = 1; k <= 4; k++) {
      var seat = (g.dealer + k) % 4
      var p = g.players[seat]
      if (p.folded || p.total < levels[l]) continue
      if (scores[seat] > best) { best = scores[seat]; winners = [seat] }
      else if (scores[seat] === best) winners.push(seat)
    }
    var share = Math.floor(amount / winners.length)
    var rest = amount - share * winners.length
    for (i = 0; i < winners.length; i++) won[winners[i]] += share + (i < rest ? 1 : 0)
    previous = levels[l]
  }

  var list = []
  for (i = 0; i < 4; i++) {
    if (won[i] <= 0) continue
    pay(g, i, won[i])
    list.push({ seat: i, amount: won[i], hand: showdown ? category(scores[i]) : -1 })
  }
  g.result = { showdown: showdown, winners: list, pot: pot(g) }
  g.turn = -1
  g.phase = "over"
}

// ------------------------------------------------------------------ bots

// Probabilidad de ganar contra `rivals` manos al azar. Solo conoce las
// cartas propias y las comunes.
function equity(cards, board, rivals, rng, simulations) {
  var known = cards.concat(board)
  var unseen = []
  for (var c = 0; c < 52; c++) if (known.indexOf(c) < 0) unseen.push(c)
  var missing = 5 - board.length
  var need = missing + rivals * 2
  var points = 0
  for (var n = 0; n < simulations; n++) {
    for (var i = 0; i < need; i++) {
      var j = i + Math.floor(rng() * (unseen.length - i))
      var t = unseen[i]; unseen[i] = unseen[j]; unseen[j] = t
    }
    var full = board.concat(unseen.slice(0, missing))
    var mine = evaluate(cards.concat(full))
    var ties = 0
    var lost = false
    for (var r = 0; r < rivals && !lost; r++) {
      var at = missing + r * 2
      var other = evaluate([unseen[at], unseen[at + 1]].concat(full))
      if (other > mine) lost = true
      else if (other === mine) ties++
    }
    if (!lost) points += 1 / (ties + 1)
  }
  return points / simulations
}

// Fuerza de la jugada propia: 0 nada, 1 pareja, 2 doble pareja, 3 trío o mejor.
// No cuenta lo que ya está en la mesa, porque eso lo tienen todos.
function madeLevel(cards, board) {
  var mine = category(evaluate(cards.concat(board)))
  if (board.length > 0 && mine <= category(evaluate(board))) return 0
  return Math.min(3, mine)
}

function decide(g, seat) {
  var profile = PROFILES[seat]
  var p = g.players[seat]
  var o = options(g, seat)
  var preflop = g.stage === 0
  var facingBet = g.raises > 0 && o.toCall > 0
  var total = pot(g)
  var i

  var rivals = 0
  for (i = 0; i < 4; i++) {
    var q = g.players[i]
    if (i === seat || q.folded) continue
    // Ante una apuesta solo cuentan quienes ya la pusieron.
    if (!facingBet || q.bet >= g.currentBet || q.allIn) rivals++
  }
  rivals = Math.max(1, rivals)

  var e = equity(p.cards, g.board, rivals, g.rng, SIMULATIONS)
  var fair = 1 / (rivals + 1)
  var edge = (preflop ? profile.edgePre : profile.edgePost) + g.raises * (preflop ? 0.12 : 0.15)
  var made = madeLevel(p.cards, g.board)
  var strong = e > fair + edge * (1 - fair)
  var wantsRaise = strong && g.rng() > 0.15
  if (!preflop && made > 0 && !wantsRaise) {
    // Con jugada presiona; si ya le subieron, solo insiste con una buena.
    var again = [0, 0.15, 0.45, 0.85][made]
    wantsRaise = e > fair && g.rng() < profile.press[made] * Math.pow(again, g.raises)
  }
  var bluffs = !wantsRaise && g.raises === 0 && g.rng() < profile.bluff
  if (o.canRaise && (wantsRaise || bluffs)) {
    // El farol imita el tamaño de una jugada fuerte: la cantidad no lo delata.
    var level = bluffs ? 1 + Math.floor(g.rng() * 3) : (strong ? Math.max(2, made) : made)
    return { type: "raise", amount: raiseTarget(g, o, profile, total, level) }
  }

  if (o.toCall === 0) return { type: "call", amount: 0 }
  if (preflop && !facingBet)
    return { type: e > fair + profile.limp ? "call" : "fold", amount: 0 }

  var odds = o.toCall / (total + o.toCall)
  var caution = 0.08 * Math.min(1, o.toCall / total) + 0.03 * Math.min(3, g.raises)
  return { type: e > odds + caution + profile.margin ? "call" : "fold", amount: 0 }
}

function raiseTarget(g, o, profile, total, level) {
  var wobble = 0.75 + g.rng() * 0.5
  var to
  if (g.stage === 0 && g.raises === 0) {
    to = g.bb * (1.5 + profile.size * 2) * wobble
  } else {
    var fraction = [0.4, 0.5, 0.7, 0.9][level]
    // De vez en cuando, un golpe de más del bote para meter miedo.
    if (level >= 2 && g.rng() < 0.12 * profile.size) fraction = 1.8
    to = g.currentBet + (total + o.toCall) * fraction * profile.size * wobble
  }
  to = Math.round(to / g.sb) * g.sb
  // Apostar más de lo que la persona puede igualar no aporta nada.
  var me = g.players[HUMAN]
  return Math.max(o.minTo, Math.min(to, me.bet + me.stack))
}

// Un paso automático: decide un bot o se destapan cartas.
function tick(g) {
  if (g.phase === "dealing") return deal(g)
  if (g.phase !== "betting" || g.turn === HUMAN) return false
  var d = decide(g, g.turn)
  return act(g, d.type, d.amount)
}

// Copia para la interfaz. Las cartas de los bots solo salen al mostrarse.
function view(g) {
  var me = g.players[HUMAN]
  var over = g.phase === "over"
  var seats = []
  for (var i = 0; i < 4; i++) {
    var p = g.players[i]
    var show = i === HUMAN || (over && g.result && g.result.showdown && !p.folded)
    var won = false
    if (over && g.result)
      for (var w = 0; w < g.result.winners.length; w++) if (g.result.winners[w].seat === i) won = true
    seats.push({
      seat: i, profile: i === HUMAN ? "" : PROFILES[i].key,
      cards: show ? p.cards.slice() : [-1, -1],
      hand: show && p.cards.length ? category(evaluate(p.cards.concat(g.board))) : -1,
      folded: p.folded, allIn: p.allIn, bet: p.bet, last: p.last,
      dealer: g.dealer === i, turn: g.turn === i, won: won
    })
  }
  var myTurn = g.phase === "betting" && g.turn === HUMAN
  var o = myTurn ? options(g, HUMAN) : { toCall: 0, canRaise: false, minTo: 0, maxTo: 0 }
  return {
    phase: g.phase, board: g.board.slice(), seats: seats, myTurn: myTurn,
    pot: over && g.result ? g.result.pot : pot(g),
    toCall: o.toCall, canRaise: o.canRaise, minTo: o.minTo, maxTo: o.maxTo,
    currentBet: g.currentBet,
    stack: me.stack, sb: g.sb, bb: g.bb, hands: g.hands, start: g.start, recharges: g.recharges,
    // Durante la mano, lo que está en el bote aún no es pérdida.
    profit: (over ? me.stack : g.handStart) - g.start * (1 + g.recharges),
    result: over ? g.result : null, broke: over && me.stack === 0,
    watching: me.folded || me.allIn
  }
}

if (typeof module !== "undefined" && module.exports)
  module.exports = { evaluate: evaluate, madeLevel: madeLevel, category: category, newGame: newGame, startHand: startHand,
    recharge: recharge, act: act, deal: deal, options: options, decide: decide, tick: tick, view: view,
    equity: equity, finish: finish, pot: pot, shuffledDeck: shuffledDeck }
