// node --test tests/poker.test.mjs
import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const mod = { exports: {} }
new Function("module", readFileSync(new URL("../poker.js", import.meta.url), "utf8"))(mod)
const P = mod.exports

const c = s => s.split(" ").map(x => "23456789TJQKA".indexOf(x[0]) * 4 + "shdc".indexOf(x[1]))
const ev = s => P.evaluate(c(s))
const cat = s => P.category(ev(s))
function seeded(a) {
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

test("categorías", () => {
  const cases = ["As Kh 9d 7c 5s 3h 2d", "As Ah 9d 7c 5s 3h 2d", "As Ah 9d 9c 5s 3h 2d", "As Ah Ad 9c 5s 3h 2d",
    "9s 8h 7d 6c 5s Ah Kd", "As Js 9s 5s 2s Kh Kd", "As Ah Ad 9c 9s 3h 2d", "As Ah Ad Ac 9s 3h 2d",
    "9s 8s 7s 6s 5s Ah Kd", "As Ks Qs Js Ts 2h 2d"]
  cases.forEach((h, i) => assert.equal(cat(h), i, h))
  assert.equal(cat("As Ah"), 1)
})

test("casos límite y desempates", () => {
  assert.equal(cat("As 2h 3d 4c 5s Kh Qd"), 4)
  assert.ok(ev("As 2h 3d 4c 5s Kh Qd") < ev("6s 2h 3d 4c 5s Kh Qd"))
  assert.equal(cat("Qs Kh Ad 2c 3s 7h 8d"), 0)
  assert.equal(cat("As 2s 3s 4s 5s Kh Qd"), 8)
  assert.equal(cat("As Ah Ad 9c 9s 9h 2d"), 6)
  assert.ok(ev("As Ah Ad 9c 9s 9h 2d") > ev("Ks Kh Kd Ac As 9h 2d"))
  assert.ok(ev("As Ah Kd 7c 5s") > ev("Ad Ac Qd 7h 5h"))
  assert.equal(ev("As Ah Kd Qc Js 3h 2d"), ev("Ad Ac Kh Qs Jd 4h 2c"))
  // Tres parejas: el desempate puede venir de la tercera.
  assert.equal(ev("As Ah Kd Kc Qs Qh 2d"), ev("As Ah Kd Kc Qs 3h 2d"))
  assert.ok(ev("As Js 9s 5s 3s 2s Kd") === ev("As Js 9s 5s 3s Kh Kd"))
  assert.equal(ev("As Ah Ad Ac Ks Kh Kd"), ev("As Ah Ad Ac Ks 2h 3d"))
})

test("evaluador de 7 igual al mejor de 21 combinaciones de 5", () => {
  const rng = seeded(5)
  for (let n = 0; n < 3000; n++) {
    const h = P.shuffledDeck(rng).slice(0, 7)
    let best = 0
    for (let i = 0; i < 7; i++) for (let j = i + 1; j < 7; j++)
      best = Math.max(best, P.evaluate(h.filter((_, k) => k !== i && k !== j)))
    assert.equal(P.evaluate(h), best)
  }
})

test("frecuencias conocidas de manos de 5 cartas", () => {
  const count = Array(10).fill(0)
  for (let a = 0; a < 48; a++) for (let b = a + 1; b < 49; b++) for (let d = b + 1; d < 50; d++)
    for (let e = d + 1; e < 51; e++) for (let f = e + 1; f < 52; f++) count[P.category(P.evaluate([a, b, d, e, f]))]++
  assert.deepEqual(count, [1302540, 1098240, 123552, 54912, 10200, 5108, 3744, 624, 36, 4])
})

function table(totals, cards, folded = []) {
  const g = P.newGame(1000, seeded(1))
  g.dealer = 3
  g.board = c("2s 7h 9d Jc 3s")
  g.players.forEach((p, i) => { p.total = totals[i]; p.cards = c(cards[i]); p.folded = folded.includes(i)
    if (i === 0) p.stack = 0; else p.net = -totals[i] })
  P.finish(g)
  return g
}

test("bote lateral, devolución y empate", () => {
  let g = table([50, 200, 200, 80], ["As Ah", "Ks Kh", "Qs Qh", "4s 4h"], [3])
  assert.equal(g.players[0].stack, 200)
  assert.equal(g.players[1].net, 330 - 200)
  g = table([100, 300, 100, 0], ["As Ah", "Ks Kh", "Qs Qh", "4s 4h"], [3])
  assert.equal(g.players[0].stack, 300)
  assert.equal(g.players[1].net, -100)
  g = table([10, 10, 5, 0], ["As Kh", "Ad Kc", "Qs Qh", "4s 4h"], [2, 3])
  assert.equal(g.players[0].stack, 13) // ficha sobrante: primero a la izquierda del repartidor
  assert.equal(g.players[1].net, 2)
})

test("la ciega grande puede subir y la subida mínima se respeta", () => {
  const g = P.newGame(1000, seeded(2))
  g.dealer = 1 // tras startHand reparte 2: ciegas 3 y 0
  P.startHand(g)
  assert.equal(g.turn, 1)
  P.act(g, "call"); P.act(g, "call"); P.act(g, "call")
  assert.equal(g.turn, 0)
  const o = P.options(g, 0)
  assert.deepEqual([o.toCall, o.canRaise, o.minTo, o.maxTo], [0, true, 20, 1000])
  P.act(g, "raise", 50)
  assert.equal(P.options(g, g.turn).minTo, 90)
})

test("un all-in corto no reabre las subidas", () => {
  const g = P.newGame(1000, seeded(3))
  g.players[0].stack = 45
  g.dealer = 2 // reparte 3: ciegas 0 y 1, habla 2
  P.startHand(g)
  P.act(g, "raise", 40)
  P.act(g, "fold")
  P.act(g, "raise", 9999)
  assert.equal(g.players[0].last.type, "allin")
  assert.equal(g.currentBet, 45)
  P.act(g, "fold")
  assert.equal(g.turn, 2)
  assert.equal(P.options(g, 2).canRaise, false)
})

test("los bots no usan las cartas de la persona", () => {
  for (let n = 0; n < 200; n++) {
    const play = swap => {
      const g = P.newGame(1000, seeded(n))
      P.startHand(g)
      if (swap) g.players[0].cards = [g.deck[0], g.deck[1]]
      if (g.turn === 0) P.act(g, "call")
      g.rng = seeded(n + 9)
      return P.decide(g, g.turn)
    }
    assert.deepEqual(play(false), play(true))
  }
})

test("la jugada propia no cuenta lo que ya está en la mesa", () => {
  const level = (h, b) => P.madeLevel(c(h), c(b))
  assert.equal(level("As Kh", "9s 9d 4c"), 0)
  assert.equal(level("As Kh", "Ad 7d 4c"), 1)
  assert.equal(level("As Kh", "Ad Kd 4c"), 2)
  assert.equal(level("4s 4h", "Ad Kd 4c"), 3)
  assert.equal(level("2s 3h", "Td Jh Qs Kc Ad"), 0)
})

test("con mejor jugada apuestan más a menudo y más fuerte", () => {
  const rate = hand => {
    let raises = 0, sum = 0
    for (let n = 0; n < 900; n++) {
      const g = P.newGame(5000, seeded(n))
      P.startHand(g)
      g.stage = 1; g.board = c("Kd 8s 3h"); g.currentBet = 0; g.raises = 0
      const seat = 1 + n % 3
      g.players.forEach(p => { p.bet = 0; p.acted = false; p.total = 50 })
      g.players[seat].cards = c(hand); g.turn = seat
      const d = P.decide(g, seat)
      if (d.type === "raise") { raises++; sum += d.amount }
    }
    return [raises / 900, sum / raises]
  }
  const [air, pair, set] = ["5c 4d", "8d Ac", "8d 8c"].map(rate)
  assert.ok(air[0] < 0.25 && pair[0] > air[0] + 0.15 && set[0] > pair[0] + 0.1, String([air, pair, set]))
  assert.ok(set[1] > pair[1], String([pair, set]))
  assert.ok(air[1] > pair[1] * 0.9, "el farol no debe delatarse por pequeño")
})

test("la vista no filtra cartas ocultas", () => {
  const g = P.newGame(1000, seeded(8))
  P.startHand(g)
  P.view(g).seats.slice(1).forEach(s => { assert.deepEqual(s.cards, [-1, -1]); assert.equal(s.hand, -1) })
})

test("miles de manos: se conservan las fichas y nada se bloquea", t => {
  const stats = [1, 2, 3].map(() => ({ played: 0, raised: 0 }))
  let showdowns = 0, hands = 0, slow = 0
  for (let s = 0; s < 40; s++) {
    const rng = seeded(100 + s)
    const g = P.newGame([100, 157, 1000, 5000][s % 4], rng)
    for (let h = 0; h < 100; h++) {
      if (g.players[0].stack === 0) assert.ok(P.recharge(g))
      assert.ok(P.startHand(g))
      const seen = new Set()
      for (let n = 0; g.phase !== "over"; n++) {
        assert.ok(n < 200, "mano bloqueada")
        if (g.turn === 0) {
          const v = P.view(g), r = rng()
          P.act(g, r < 0.15 ? "fold" : r < 0.75 || !v.canRaise ? "call" : "raise",
            rng() < 0.15 ? v.maxTo : v.minTo + rng() * 5 * g.bb)
        } else {
          const seat = g.turn, stage = g.stage, t0 = performance.now()
          assert.ok(P.tick(g))
          slow = Math.max(slow, performance.now() - t0)
          const last = seat > 0 && g.players[seat].last
          if (last && stage === 0 && ["call", "raise"].includes(last.type)) seen.add(seat)
          if (last && stage === 0 && last.type === "raise") stats[seat - 1].raised++
        }
        assert.ok(g.players[0].stack >= 0 && Number.isInteger(g.players[0].stack))
      }
      seen.forEach(x => stats[x - 1].played++)
      hands++
      if (g.result.showdown) showdowns++
      const bots = g.players[1].net + g.players[2].net + g.players[3].net
      assert.equal(g.players[0].stack + bots, g.start * (1 + g.recharges))
      assert.equal(P.view(g).profit + bots, 0)
    }
  }
  stats.forEach((x, i) => t.diagnostic(`bot ${i + 1}: juega ${(100 * x.played / hands).toFixed(0)} %, sube ${(100 * x.raised / hands).toFixed(0)} %`))
  t.diagnostic(`showdown ${(100 * showdowns / hands).toFixed(0)} %; decisión más lenta ${slow.toFixed(1)} ms`)
  assert.ok(stats[0].played < stats[2].played && stats[2].played < stats[1].played)
})

test("todos los idiomas tienen los mismos textos y huecos", () => {
  const m = { exports: {} }
  new Function("module", readFileSync(new URL("../strings.js", import.meta.url), "utf8"))(m)
  const { LANGUAGES, TEXTS, t, number } = m.exports
  const holes = s => (s.match(/%\d/g) || []).sort().join()
  for (const { code } of LANGUAGES) {
    assert.deepEqual(Object.keys(TEXTS[code]).sort(), Object.keys(TEXTS.en).sort(), code)
    for (const k in TEXTS.en) assert.equal(holes(TEXTS[code][k]), holes(TEXTS.en[k]), code + " " + k)
  }
  assert.equal(t("xx", "you"), "You")
  assert.equal(number("en", 1234567), "1,234,567")
  assert.equal(number("es", -2500), "-2.500")
})
