// Chandigarh road graph built from OpenStreetMap (see scripts/build-network.mjs).
// Nodes are road junctions, edges are directed road segments with real geometry,
// and every intersection carries one two-phase traffic signal controller.

import { decodePolyline } from './polyline.js'

const YELLOW = 4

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

function hash(id) {
  let h = 2166136261
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619) >>> 0
  return h
}

// Default fixed-time plan for an intersection, by the class of the roads that meet.
// cycle = [main green, main yellow, cross green, cross yellow]. Bigger roads get longer
// cycles and a larger share of green; offsets are uncoordinated (like most fixed-time
// signals) so routing has genuinely better and worse choices.
// ranks: best road class on the main and cross approaches (0 trunk … 4 unclassified, -1 none).
export function defaultPlan(signal) {
  const [ra, rb] = signal.ranks ?? [2, 2]
  let cycle
  if (signal.kind === 'crossing') cycle = [40, YELLOW, 12, YELLOW]
  else {
    const weight = (r) => (r < 0 ? 1 : Math.max(1, 5 - r))
    const big = signal.kind === 'roundabout' || (ra >= 0 && ra <= 2 && rb >= 0 && rb <= 2)
    const C = big ? 120 : 90
    const green = C - 2 * YELLOW
    const wa = weight(ra)
    const wb = rb < 0 ? 1 : weight(rb)
    const main = Math.min(green - 15, Math.max(20, Math.round((green * wa) / (wa + wb))))
    cycle = [main, YELLOW, green - main, YELLOW]
  }
  return { cycle, phaseOffset: hash(signal.id) % cycleLength(cycle) }
}

// Peak-hour slowdown (Indian Standard Time). Multiplier on free-flow travel time.
const ARTERIAL_PROFILE = [[0, 0.85], [6, 0.9], [8, 1.3], [9.25, 1.65], [10.5, 1.25], [13, 1.15], [17, 1.4], [18.5, 1.7], [20, 1.25], [22, 0.95], [24, 0.85]]
const IST_OFFSET_H = 5.5

export function congestionFactor(epochSeconds, cls) {
  const h = (((epochSeconds / 3600 + IST_OFFSET_H) % 24) + 24) % 24
  let i = 1
  while (ARTERIAL_PROFILE[i][0] < h) i++
  const [h0, f0] = ARTERIAL_PROFILE[i - 1]
  const [h1, f1] = ARTERIAL_PROFILE[i]
  const f = f0 + ((f1 - f0) * (h - h0)) / (h1 - h0)
  // Trunk/primary/secondary/roundabouts feel the peak fully; smaller roads less so.
  return cls <= 2 || cls === 6 ? f : 1 + (f - 1) * 0.6
}

export class RoadGraph {
  constructor(data) {
    this.meta = data.meta
    this.classes = data.classes
    this.nodes = data.nodes.map(([lat, lon]) => ({ lat, lon }))
    this.baseNodeCount = this.nodes.length
    this.out = this.nodes.map(() => [])
    this.edgeIndex = new Map()
    for (const [from, to, length, time, name, poly, cls = 3, group = -1] of data.edges) {
      this._addEdge({ from, to, length, time, name: name >= 0 ? data.names[name] : null, poly, cls, group, coords: null, cum: null })
    }

    this.signals = data.signals
    this.signalById = new Map(this.signals.map((s) => [s.id, s]))
    this.nodeSignal = new Array(this.nodes.length).fill(null)
    for (const s of this.signals) for (const n of s.nodes) this.nodeSignal[n] = s.id
    this.trafficLights = Object.fromEntries(this.signals.map((s) => [s.id, { ...defaultPlan(s), isManual: false, manualState: null }]))

    // Two virtual nodes for trip endpoints snapped onto the middle of a road.
    this.START = this.nodes.length
    this.END = this.START + 1
    this.nodes.push({ lat: 0, lon: 0, virtual: true }, { lat: 0, lon: 0, virtual: true })
    this.out.push([], [])
    this.nodeSignal.push(null, null)
    this.virtualEdges = []
    this._factorCache = new Map()
  }

  _addEdge(edge) {
    this.out[edge.from].push(edge)
    this.edgeIndex.set(edge.from * 100000 + edge.to, edge)
    return edge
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
    if (!edge.coords) edge.coords = decodePolyline(edge.poly)
    if (!edge.cum) {
      const c = edge.coords
      edge.cum = [0]
      for (let i = 1; i < c.length; i++) edge.cum.push(edge.cum[i - 1] + haversine(c[i - 1][0], c[i - 1][1], c[i][0], c[i][1]))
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
    for (let i = 0; i < this.baseNodeCount; i++) {
      const n = this.nodes[i]
      const d = (n.lat - lat) ** 2 + ((n.lon - lon) * k) ** 2
      if (d < bestD) {
        bestD = d
        best = i
      }
    }
    return best
  }

  // Closest point on any road: { edge, fraction (by length), point, distance (m) }.
  nearestRoadPoint(lat, lon) {
    const k = Math.cos((lat * Math.PI) / 180)
    let best = null
    for (let n = 0; n < this.baseNodeCount; n++) {
      for (const edge of this.out[n]) {
        const c = this.edgeCoords(edge)
        for (let i = 1; i < c.length; i++) {
          const ax = c[i - 1][1] * k
          const ay = c[i - 1][0]
          const dx = c[i][1] * k - ax
          const dy = c[i][0] - ay
          const len2 = dx * dx + dy * dy || 1e-18
          const t = Math.max(0, Math.min(1, ((lon * k - ax) * dx + (lat - ay) * dy) / len2))
          const px = ax + t * dx
          const py = ay + t * dy
          const d = (lon * k - px) ** 2 + (lat - py) ** 2
          if (!best || d < best.d) best = { d, edge, seg: i, t, point: [py, px / k] }
        }
      }
    }
    const { edge, seg, t, point } = best
    const total = edge.cum[edge.cum.length - 1] || 1
    const along = edge.cum[seg - 1] + t * (edge.cum[seg] - edge.cum[seg - 1])
    return { edge, fraction: along / total, point, distance: haversine(lat, lon, point[0], point[1]) }
  }

  // Split an edge's geometry at a fraction: [from..P], [P..to].
  _split(edge, fraction, point) {
    const c = this.edgeCoords(edge)
    const target = fraction * (edge.cum[edge.cum.length - 1] || 1)
    let i = 1
    while (i < c.length - 1 && edge.cum[i] < target) i++
    return [[...c.slice(0, i), point], [point, ...c.slice(i)]]
  }

  _virtual(from, to, host, part, coords) {
    return this._addEdge({
      from,
      to,
      length: host.length * part,
      time: host.time * part,
      name: host.name,
      cls: host.cls,
      group: to === this.END ? -1 : host.group,
      coords,
      cum: null,
      virtual: true,
    })
  }

  // Attach trip start/end to the nearest road points via the START/END virtual nodes.
  setTripEndpoints(start, end) {
    for (const e of this.virtualEdges) {
      this.out[e.from] = this.out[e.from].filter((x) => x !== e)
      this.edgeIndex.delete(e.from * 100000 + e.to)
    }
    this.virtualEdges = []
    const s = this.nearestRoadPoint(start.lat, start.lon)
    const t = this.nearestRoadPoint(end.lat, end.lon)
    Object.assign(this.nodes[this.START], { lat: s.point[0], lon: s.point[1] })
    Object.assign(this.nodes[this.END], { lat: t.point[0], lon: t.point[1] })

    const sides = (snap) => {
      const list = [{ edge: snap.edge, f: snap.fraction }]
      const rev = this.getEdge(snap.edge.to, snap.edge.from)
      if (rev && !rev.virtual) list.push({ edge: rev, f: 1 - snap.fraction })
      return list
    }
    for (const { edge, f } of sides(s)) {
      const [, tail] = this._split(edge, f, s.point)
      this.virtualEdges.push(this._virtual(this.START, edge.to, edge, 1 - f, tail))
    }
    for (const { edge, f } of sides(t)) {
      const [head] = this._split(edge, f, t.point)
      this.virtualEdges.push(this._virtual(edge.from, this.END, edge, f, head))
    }
    // Both points on the same road segment, in driving order: go straight there.
    for (const a of sides(s)) {
      for (const b of sides(t)) {
        if (a.edge === b.edge && b.f > a.f) {
          const [, tail] = this._split(a.edge, a.f, s.point)
          const [head] = this._split({ ...a.edge, coords: tail, cum: null }, (b.f - a.f) / (1 - a.f || 1), t.point)
          this.virtualEdges.push(this._virtual(this.START, this.END, a.edge, b.f - a.f, head))
        }
      }
    }
    return { start: this.START, end: this.END, startSnap: s, endSnap: t }
  }

  // Travel time of an edge when entered at `epochSeconds`.
  edgeTime(edge, epochSeconds) {
    const minute = Math.floor(epochSeconds / 60)
    let factors = this._factorCache.get(minute)
    if (!factors) {
      if (this._factorCache.size > 500) this._factorCache.clear()
      factors = this.classes.map((_, cls) => congestionFactor(minute * 60, cls))
      this._factorCache.set(minute, factors)
    }
    return edge.time * factors[edge.cls]
  }

  // Signal you queue at when driving from -> to: only when entering an intersection,
  // not while moving between nodes of the same one (roundabout ring, dual carriageway).
  signalEntered(from, to) {
    const s = this.nodeSignal[to]
    return s && s !== this.nodeSignal[from] ? s : null
  }

  // Phase window [start, end) in the cycle when `group` (0 main road, 1 cross road) has green.
  greenWindow(light, group) {
    const [g0, y0, g1] = light.cycle
    return group === 1 ? [g0 + y0, g0 + y0 + g1] : [0, g0]
  }

  // Seconds a vehicle arriving on approach `group` at `arrivalTime` waits for green.
  // Yellow is treated as stop; a manual override holds every approach (red blocks the junction).
  redWait(light, arrivalTime, group = 0) {
    if (light.isManual && light.manualState) {
      if (light.manualState === 'green') return 0
      if (light.manualState === 'yellow') return light.cycle[1]
      return Infinity
    }
    const total = cycleLength(light.cycle)
    const t = (((arrivalTime + (light.phaseOffset || 0)) % total) + total) % total
    const [a, b] = this.greenWindow(light, group)
    if (t >= a && t < b) return 0
    return (((a - t) % total) + total) % total
  }

  // Cost of driving from -> to when leaving `from` at `departureTime`:
  // drive time (with congestion) plus the wait at the signal on arrival at `to`.
  getEdgeCost(from, to, departureTime) {
    const edge = this.getEdge(from, to)
    if (!edge) return Infinity
    const drive = this.edgeTime(edge, departureTime)
    const signal = this.signalEntered(from, to)
    if (!signal) return drive
    return drive + this.redWait(this.trafficLights[signal], departureTime + drive, Math.max(edge.group, 0))
  }

  getCurrentState(light, simTime, group = 0) {
    if (light.isManual && light.manualState) return { state: light.manualState, timeRemaining: null }
    const total = cycleLength(light.cycle)
    const t = (((simTime + (light.phaseOffset || 0)) % total) + total) % total
    const [a, b] = this.greenWindow(light, group)
    const yellow = group === 1 ? light.cycle[3] : light.cycle[1]
    const until = (x) => Math.ceil((((x - t) % total) + total) % total) || total
    if (t >= a && t < b) return { state: 'green', timeRemaining: until(b) }
    if (t >= b && t < b + yellow) return { state: 'yellow', timeRemaining: until(b + yellow) }
    return { state: 'red', timeRemaining: until(a) }
  }
}
