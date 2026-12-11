import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { existsSync } from 'node:fs'
import NETWORK from '../src/data/chandigarh-network.json' with { type: 'json' }
import { RoadGraph, congestionFactor, cycleLength, defaultPlan } from '../src/engine/graph.js'
import { SignalNetwork } from '../src/engine/network.js'
import { TimeDependentRouter } from '../src/engine/routing.js'
import { Trip } from '../src/engine/trip.js'
import { decodePolyline, encodePolyline } from '../src/engine/polyline.js'

// 2026-12-11 08:00 IST and 14:30 IST
const PEAK = Date.UTC(2026, 11, 11, 2, 30) / 1000 + 1800 * 3
const MIDDAY = Date.UTC(2026, 11, 11, 9, 0) / 1000
const TRIPS = [
  [{ lat: 30.76437, lon: 76.77628 }, { lat: 30.70216, lon: 76.82145 }], // PGIMER -> Railway Station
  [{ lat: 30.71632, lon: 76.74467 }, { lat: 30.74201, lon: 76.82146 }], // ISBT 43 -> Sukhna Lake
  [{ lat: 30.76013, lon: 76.76623 }, { lat: 30.70533, lon: 76.80115 }], // PU -> Elante
]

function setup() {
  const network = new SignalNetwork(NETWORK)
  return { network, graph: network.graph, router: new TimeDependentRouter(network.graph) }
}

// Exhaustive search over simple paths on a tiny graph, for checking Dijkstra.
function bruteForce(router, start, end, dep) {
  let best = Infinity
  const walk = (node, path, seen) => {
    if (node === end) return void (best = Math.min(best, router.pathCost(path, dep, end)))
    for (const { to } of router.graph.getNeighbors(node)) if (!seen.has(to)) walk(to, [...path, to], new Set(seen).add(to))
  }
  walk(start, [start], new Set([start]))
  return best
}

test('polyline round-trips', () => {
  const pts = [[30.7398, 76.7827], [30.74, 76.79], [30.701, 76.8215]]
  assert.deepEqual(decodePolyline(encodePolyline(pts)), pts)
})

test('network data is consistent', () => {
  const { graph } = setup()
  assert.equal(graph.signals.length, NETWORK.meta.counts.signals)
  assert.ok(graph.signals.length > 400)
  for (const s of graph.signals) {
    assert.match(s.id, /^j\d+$/)
    for (const n of s.nodes) assert.equal(graph.nodeSignal[n], s.id)
  }
})

test('default plans are valid two-phase cycles', () => {
  for (const s of NETWORK.signals) {
    const { cycle, phaseOffset } = defaultPlan(s)
    assert.equal(cycle.length, 4)
    assert.ok(cycle.every((x) => Number.isInteger(x) && x >= 1 && x <= 300), `${s.id} ${cycle}`)
    assert.ok(phaseOffset >= 0 && phaseOffset < cycleLength(cycle))
    assert.ok([90, 120, 60].includes(cycleLength(cycle)), `${s.id} cycle ${cycleLength(cycle)}`)
  }
})

test('main and cross approaches never both have green', () => {
  const { graph } = setup()
  for (const s of graph.signals.slice(0, 50)) {
    const light = graph.trafficLights[s.id]
    for (let t = 0; t < cycleLength(light.cycle); t += 0.5) {
      const a = graph.getCurrentState(light, t, 0).state
      const b = graph.getCurrentState(light, t, 1).state
      assert.ok(!(a === 'green' && b === 'green'), `${s.id} at ${t}`)
      assert.equal(graph.redWait(light, t, 0) === 0, a === 'green')
    }
  }
})

test('rush hour is slower than midday', () => {
  assert.ok(congestionFactor(PEAK, 0) > 1.4)
  assert.ok(congestionFactor(MIDDAY, 0) < 1.25)
  assert.ok(congestionFactor(PEAK, 4) < congestionFactor(PEAK, 0))
})

test('time-dependent Dijkstra matches exhaustive search on a small network', () => {
  // 3x3 grid of two-way roads with a signal at every node.
  const nodes = []
  const edges = []
  const signals = []
  const id = (r, c) => r * 3 + c
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) nodes.push([30.7 + r * 0.005, 76.7 + c * 0.005])
  const link = (a, b, time, group) => {
    const poly = encodePolyline([nodes[a], nodes[b]])
    edges.push([a, b, 500, time, -1, poly, 2, group], [b, a, 500, time, -1, encodePolyline([nodes[b], nodes[a]]), 2, group])
  }
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 3; c++) {
      if (c < 2) link(id(r, c), id(r, c + 1), 30 + 7 * r + 3 * c, 0)
      if (r < 2) link(id(r, c), id(r + 1, c), 40 + 5 * c + 2 * r, 1)
      signals.push({ id: `j${id(r, c) + 1}`, name: `n${id(r, c)}`, kind: 'junction', osm: false, lat: 0, lon: 0, nodes: [id(r, c)], ranks: [2, 2] })
    }
  const data = { meta: {}, classes: NETWORK.classes, names: [], nodes, edges, signals }
  const graph = new RoadGraph(data)
  const router = new TimeDependentRouter(graph)
  for (let dep = MIDDAY; dep < MIDDAY + 120; dep += 7) {
    for (const [a, b] of [[0, 8], [2, 6], [8, 0], [1, 7]]) {
      const { cost } = router.shortestPath(a, b, dep)
      assert.ok(Math.abs(cost - bruteForce(router, a, b, dep)) < 1e-6, `dep ${dep} ${a}->${b}`)
    }
  }
})

test('routes snap to the road and stay consistent', () => {
  const { graph, router } = setup()
  const edgeCount = () => graph.out.reduce((n, list) => n + list.length, 0)
  const base = edgeCount()
  for (const [s, e] of TRIPS) {
    const { start, end, startSnap, endSnap } = graph.setTripEndpoints(s, e)
    assert.ok(startSnap.distance < 1200 && endSnap.distance < 1200) // Sukhna Lake sits ~1 km from the nearest main road
    const routes = router.alternativeRoutes(start, end, MIDDAY, 3)
    assert.equal(routes.length, 3)
    const [best] = routes
    assert.ok(Math.abs(best.cost - router.pathCost(best.path, MIDDAY, end)) < 1e-6)
    for (const r of routes) assert.ok(r.cost >= best.cost - 1e-6)
    const blind = router.signalBlindRoute(start, end, MIDDAY)
    assert.ok(blind.cost >= best.cost - 1e-6, 'signal-aware route is never slower than the signal-blind one')
    const d = router.routeDetails(best.path, MIDDAY)
    assert.ok(Math.abs(d.totalTime - best.cost) < 1e-6)
  }
  // Re-planning replaces the virtual edges instead of piling them up.
  graph.setTripEndpoints(...TRIPS[0])
  graph.setTripEndpoints(...TRIPS[0])
  assert.ok(edgeCount() - base <= 8)
})

test('a point on a road snaps onto it', () => {
  const { graph } = setup()
  const edge = graph.out[100][0]
  const [lat, lon] = graph.pointAlong(edge, 0.5)
  const snap = graph.nearestRoadPoint(lat, lon)
  assert.ok(snap.distance < 1)
})

test('rush hour changes the trip time', () => {
  const { graph, router } = setup()
  const { start, end } = graph.setTripEndpoints(...TRIPS[0])
  const peak = router.shortestPath(start, end, PEAK).cost
  const midday = router.shortestPath(start, end, MIDDAY).cost
  assert.ok(peak > midday * 1.15, `peak ${peak} vs midday ${midday}`)
})

test('trip playback arrives exactly when predicted', () => {
  const { network, graph, router } = setup()
  for (const [s, e] of TRIPS) {
    const { start, end } = graph.setTripEndpoints(s, e)
    for (const dep of [MIDDAY, PEAK]) {
      for (const { path, cost } of router.alternativeRoutes(start, end, dep, 3)) {
        const trip = new Trip(network, path, dep)
        while (!trip.done) trip.advance(1)
        assert.ok(Math.abs(trip.t - cost) < 0.01, `simulated ${trip.t} vs predicted ${cost}`)
      }
    }
  }
})

test('a signal forced red is routed around', () => {
  const { network, graph, router } = setup()
  const { start, end } = graph.setTripEndpoints(...TRIPS[0])
  const before = router.routeDetails(router.shortestPath(start, end, MIDDAY).path, MIDDAY)
  const blocked = before.stops[Math.floor(before.stops.length / 2)].signal
  network.setManualState(blocked, 'red')
  const { path } = router.shortestPath(start, end, MIDDAY)
  assert.ok(path.length)
  assert.ok(!router.routeDetails(path, MIDDAY).stops.some((s) => s.signal === blocked))
})

test('corridor optimisation removes the waits on that route', () => {
  const { network, graph, router } = setup()
  const { start, end } = graph.setTripEndpoints(...TRIPS[1])
  const { path } = router.shortestPath(start, end, MIDDAY)
  const before = router.routeDetails(path, MIDDAY)
  assert.ok(before.waitTime > 30)
  const changed = network.optimizeCorridor(path, MIDDAY)
  assert.ok(changed.length >= before.signals - 1)
  const after = router.routeDetails(path, MIDDAY)
  assert.equal(Math.round(after.waitTime), 0)
  assert.ok(router.shortestPath(start, end, MIDDAY).cost <= after.totalTime + 1e-6)
})

test('only changed signals are saved, and they load back', () => {
  const { network } = setup()
  assert.equal(network.toApi().length, 0)
  const [a, b] = network.graph.signals
  network.setManualState(a.id, 'red')
  network.setTiming(b.id, { green: 50, yellow: 4, red: 40 })
  const saved = network.toApi()
  assert.deepEqual(saved.map((s) => s.id).sort(), [a.id, b.id].sort())

  const other = setup().network
  other.randomize()
  assert.equal(other.applyFromApi(saved), 2)
  assert.deepEqual(other.toApi(), saved)
  assert.equal(other.applyFromApi([{ id: 's1', cycle: [30, 5, 25, 5], phaseOffset: 0, isManual: false }]), 0)
})

const validatorPath = new URL('../../CE-2/src/controllers/signalController.js', import.meta.url).pathname
test('saved plans pass the CE-2 API validation', { skip: !existsSync(new URL('../../CE-2/node_modules', import.meta.url).pathname) && 'CE-2 dependencies not installed' }, () => {
  const { validateSignals, MAX_SIGNALS } = createRequire(import.meta.url)(validatorPath)
  const { network } = setup()
  for (const action of ['greenWave', 'randomize']) {
    network[action]()
    const plan = network.toApi()
    assert.ok(plan.length <= MAX_SIGNALS)
    assert.ok(validateSignals(plan), action)
  }
  network.resetAll()
  network.setManualState(network.graph.signals[0].id, 'yellow')
  assert.ok(validateSignals(network.toApi()))
})

test('background traffic stays on real roads', () => {
  const { network, graph } = setup()
  graph.setTripEndpoints(...TRIPS[0])
  for (let i = 0; i < 400; i++) network.stepVehicles(1, MIDDAY + i)
  for (const v of network.vehicles) assert.ok(!v.edge.virtual)
  for (const p of network.vehiclePositions()) assert.ok(Number.isFinite(p.lat) && Number.isFinite(p.lon))
})
