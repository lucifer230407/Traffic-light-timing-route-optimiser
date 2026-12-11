// Chandigarh road graph built from OpenStreetMap (see scripts/build-network.mjs).
// Nodes are road junctions, edges are directed road segments with real geometry,
// and every intersection carries one traffic signal controller.

import { decodePolyline } from './polyline.js'

export const DEFAULT_CYCLE = [30, 5, 25, 5] // green, yellow, red, yellow (seconds)

export function haversine(lat1, lon1, lat2, lon2) {
  const R = 6371000
  const phi1 = (lat1 * Math.PI) / 180
  const phi2 = (lat2 * Math.PI) / 180
  const dPhi = ((lat2 - lat1) * Math.PI) / 180
  const dLambda = ((lon2 - lon1) * Math.PI) / 180
  const a = Math.sin(dPhi / 2) ** 2 + Math.cos(phi1) * Math.cos(phi2) * Math.sin(dLambda / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

export function cycleLength(cycle) {
  return cycle.reduce((a, b) => a + b, 0)
}

// Default plan: uncoordinated, deterministic offsets per junction (like most fixed-time
// signals), so the router has genuinely better and worse paths to choose from.
export function defaultOffset(id) {
  let h = 2166136261
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619) >>> 0
  return h % cycleLength(DEFAULT_CYCLE)
}

export class RoadGraph {
  constructor(data) {
    this.meta = data.meta
    this.nodes = data.nodes.map(([lat, lon]) => ({ lat, lon }))
    this.out = this.nodes.map(() => [])
    this.edgeIndex = new Map()
    for (const [from, to, length, time, name, poly] of data.edges) {
      const edge = { from, to, length, time, name: name >= 0 ? data.names[name] : null, poly, coords: null, cum: null }
      this.out[from].push(edge)
      this.edgeIndex.set(from * 100000 + to, edge)
    }

    this.signals = data.signals
    this.signalById = new Map(this.signals.map((s) => [s.id, s]))
    this.nodeSignal = new Array(this.nodes.length).fill(null)
    for (const s of this.signals) for (const n of s.nodes) this.nodeSignal[n] = s.id
    this.trafficLights = Object.fromEntries(
      this.signals.map((s) => [s.id, { cycle: [...DEFAULT_CYCLE], phaseOffset: defaultOffset(s.id), isManual: false, manualState: null }]),
    )
  }

  getNode(id) {
    return this.nodes[id] || null
  }

  getNeighbors(id) {
    return this.out[id] || []
  }

  getEdge(from, to) {
    return this.edgeIndex.get(from * 100000 + to) || null
  }

  // Road geometry of an edge, decoded on first use.
  edgeCoords(edge) {
    if (!edge.coords) {
      edge.coords = decodePolyline(edge.poly)
      edge.cum = [0]
      for (let i = 1; i < edge.coords.length; i++) {
        const [a, b] = [edge.coords[i - 1], edge.coords[i]]
        edge.cum.push(edge.cum[i - 1] + haversine(a[0], a[1], b[0], b[1]))
      }
    }
    return edge.coords
  }

  // Point a fraction of the way along an edge, following its geometry.
  pointAlong(edge, fraction) {
    const coords = this.edgeCoords(edge)
    const total = edge.cum[edge.cum.length - 1] || 1
    const target = Math.min(Math.max(fraction, 0), 1) * total
    let i = 1
    while (i < coords.length - 1 && edge.cum[i] < target) i++
    const span = edge.cum[i] - edge.cum[i - 1] || 1
    const f = (target - edge.cum[i - 1]) / span
    return [coords[i - 1][0] + (coords[i][0] - coords[i - 1][0]) * f, coords[i - 1][1] + (coords[i][1] - coords[i - 1][1]) * f]
  }

  findNearestNode(lat, lon) {
    const k = Math.cos((lat * Math.PI) / 180)
    let best = null
    let bestD = Infinity
    for (let i = 0; i < this.nodes.length; i++) {
      const n = this.nodes[i]
      const d = (n.lat - lat) ** 2 + ((n.lon - lon) * k) ** 2
      if (d < bestD) {
        bestD = d
        best = i
      }
    }
    return best
  }

  // Signal you queue at when driving from -> to: only when entering an intersection,
  // not while moving between nodes of the same one (roundabout ring, dual carriageway).
  signalEntered(from, to) {
    const s = this.nodeSignal[to]
    return s && s !== this.nodeSignal[from] ? s : null
  }

  // Seconds a vehicle arriving at `light` at `arrivalTime` waits before it can go.
  // Yellow is treated as stop; a manual red blocks the junction entirely.
  redWait(light, arrivalTime) {
    if (light.isManual && light.manualState) {
      if (light.manualState === 'green') return 0
      if (light.manualState === 'yellow') return light.cycle[1]
      return Infinity
    }
    const total = cycleLength(light.cycle)
    const t = (((arrivalTime + (light.phaseOffset || 0)) % total) + total) % total
    return t < light.cycle[0] ? 0 : total - t
  }

  // Cost of driving from -> to when leaving `from` at `departureTime`:
  // drive time plus the wait at the signal on arrival at `to`.
  getEdgeCost(from, to, departureTime) {
    const edge = this.getEdge(from, to)
    if (!edge) return Infinity
    const signal = this.signalEntered(from, to)
    if (!signal) return edge.time
    return edge.time + this.redWait(this.trafficLights[signal], departureTime + edge.time)
  }

  getCurrentState(light, simTime) {
    if (light.isManual && light.manualState) return { state: light.manualState, timeRemaining: null }
    const total = cycleLength(light.cycle)
    const t = (((simTime + (light.phaseOffset || 0)) % total) + total) % total
    let cumulative = 0
    for (let i = 0; i < light.cycle.length; i++) {
      if (t < cumulative + light.cycle[i]) {
        const state = i === 0 ? 'green' : i % 2 === 1 ? 'yellow' : 'red'
        return { state, timeRemaining: Math.ceil(cumulative + light.cycle[i] - t) }
      }
      cumulative += light.cycle[i]
    }
    return { state: 'green', timeRemaining: 0 }
  }
}
