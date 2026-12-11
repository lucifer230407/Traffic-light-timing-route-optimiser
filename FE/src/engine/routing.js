// Time-dependent Dijkstra (edge cost depends on when you reach each signal and on
// time-of-day congestion), penalty-based alternatives, Yen's K-shortest paths, and a
// signal-blind baseline to show what signal-aware routing saves.

class MinHeap {
  constructor() {
    this.items = []
  }
  get size() {
    return this.items.length
  }
  push(item) {
    const a = this.items
    a.push(item)
    let i = a.length - 1
    while (i > 0) {
      const p = (i - 1) >> 1
      if (a[p].dist <= a[i].dist) break
      ;[a[p], a[i]] = [a[i], a[p]]
      i = p
    }
  }
  pop() {
    const a = this.items
    const top = a[0]
    const last = a.pop()
    if (a.length) {
      a[0] = last
      let i = 0
      for (;;) {
        const l = 2 * i + 1
        const r = l + 1
        let m = i
        if (l < a.length && a[l].dist < a[m].dist) m = l
        if (r < a.length && a[r].dist < a[m].dist) m = r
        if (m === i) break
        ;[a[m], a[i]] = [a[i], a[m]]
        i = m
      }
    }
    return top
  }
}

const edgeKey = (a, b) => a * 100000 + b

export class TimeDependentRouter {
  constructor(graph) {
    this.graph = graph
  }

  // You don't queue at the signal of the intersection you're stopping at, so hops into
  // the destination's intersection cost drive time only.
  edgeCost(from, to, departureTime, end) {
    const g = this.graph
    const endSignal = g.nodeSignal[end]
    if (to === end || (endSignal && g.nodeSignal[to] === endSignal)) {
      const edge = g.getEdge(from, to)
      return edge ? g.edgeTime(edge, departureTime) : Infinity
    }
    return g.getEdgeCost(from, to, departureTime)
  }

  // ignoreSignals: plan as a signal-unaware navigator would (drive time only).
  shortestPath(start, end, departureTime, bannedNodes = new Set(), bannedEdges = new Set(), penalty = null, ignoreSignals = false) {
    if (bannedNodes.has(start) || bannedNodes.has(end)) return { path: [], cost: Infinity }
    const n = this.graph.nodes.length
    const dist = new Float64Array(n).fill(Infinity)
    const prev = new Int32Array(n).fill(-1)
    const done = new Uint8Array(n)
    dist[start] = 0
    const heap = new MinHeap()
    heap.push({ dist: 0, node: start })

    while (heap.size) {
      const { dist: d, node } = heap.pop()
      if (done[node]) continue
      done[node] = 1
      if (node === end) {
        const path = [end]
        while (prev[path[0]] !== -1) path.unshift(prev[path[0]])
        return { path, cost: d }
      }
      for (const { to } of this.graph.getNeighbors(node)) {
        if (done[to] || bannedNodes.has(to) || bannedEdges.has(edgeKey(node, to))) continue
        let cost = ignoreSignals
          ? this.graph.edgeTime(this.graph.getEdge(node, to), departureTime + d)
          : this.edgeCost(node, to, departureTime + d, end)
        if (cost === Infinity) continue
        if (penalty) cost *= penalty.get(edgeKey(node, to)) || 1
        const nd = d + cost
        if (nd < dist[to]) {
          dist[to] = nd
          prev[to] = node
          heap.push({ dist: nd, node: to })
        }
      }
    }
    return { path: [], cost: Infinity }
  }

  pathCost(path, departureTime, end = path[path.length - 1]) {
    let total = 0
    for (let i = 0; i < path.length - 1; i++) {
      const cost = this.edgeCost(path[i], path[i + 1], departureTime + total, end)
      if (cost === Infinity) return Infinity
      total += cost
    }
    return total
  }

  // Yen's algorithm. On a real street network the 2nd..nth shortest paths are often the
  // same route with a tiny detour, so we generate up to `pool` paths in cost order and
  // return the best `k` that share at most `maxOverlap` of their length with a kept route.
  kShortestPaths(start, end, departureTime, k = 3, { pool = 10, maxOverlap = 0.7 } = {}) {
    const first = this.shortestPath(start, end, departureTime)
    if (!first.path.length) return []
    const A = [first]
    const B = []
    const seen = new Set([first.path.join(',')])

    while (A.length < pool) {
      const prevPath = A[A.length - 1].path
      for (let j = 0; j < prevPath.length - 1; j++) {
        const spur = prevPath[j]
        const root = prevPath.slice(0, j + 1)
        const bannedEdges = new Set()
        for (const { path } of A) {
          if (path.length > j + 1 && root.every((id, x) => path[x] === id)) bannedEdges.add(edgeKey(path[j], path[j + 1]))
        }
        const rootCost = this.pathCost(root, departureTime, end)
        if (rootCost === Infinity) continue
        const { path: spurPath } = this.shortestPath(spur, end, departureTime + rootCost, new Set(root.slice(0, -1)), bannedEdges)
        if (!spurPath.length) continue
        const total = root.slice(0, -1).concat(spurPath)
        const key = total.join(',')
        if (seen.has(key)) continue
        const cost = this.pathCost(total, departureTime)
        if (cost === Infinity) continue
        seen.add(key)
        B.push({ path: total, cost })
      }
      if (!B.length) break
      B.sort((a, b) => a.cost - b.cost)
      A.push(B.shift())
      if (this._distinct(A, k, maxOverlap).length >= k) break
    }
    return this._distinct(A, k, maxOverlap)
  }

  // Alternative routes by penalty re-routing: after each route is found, the roads it
  // uses get more expensive and we search again, which steers the next search onto
  // genuinely different corridors. Results are re-costed with true travel times.
  alternativeRoutes(start, end, departureTime, k = 3, { factor = 1.6, rounds = 8, maxOverlap = 0.7 } = {}) {
    const best = this.shortestPath(start, end, departureTime)
    if (!best.path.length) return []
    const found = [best]
    const seen = new Set([best.path.join(',')])
    const penalty = new Map()
    for (let i = 0; i < rounds && this._distinct(found, k, maxOverlap).length < k; i++) {
      for (const p of found) {
        for (let j = 0; j < p.path.length - 1; j++) {
          const key = edgeKey(p.path[j], p.path[j + 1])
          penalty.set(key, (penalty.get(key) || 1) * factor)
        }
      }
      const { path } = this.shortestPath(start, end, departureTime, new Set(), new Set(), penalty)
      if (!path.length || seen.has(path.join(','))) continue
      seen.add(path.join(','))
      found.push({ path, cost: this.pathCost(path, departureTime) })
    }
    const ranked = [found[0], ...found.slice(1).sort((a, b) => a.cost - b.cost)]
    return this._distinct(ranked, k, maxOverlap)
  }

  // The fastest route by drive time alone, re-costed with real signal waits: what you'd
  // get from a navigator that doesn't know the signal timings.
  signalBlindRoute(start, end, departureTime) {
    const { path } = this.shortestPath(start, end, departureTime, new Set(), new Set(), null, true)
    return path.length ? { path, cost: this.pathCost(path, departureTime, end) } : null
  }

  _distinct(paths, k, maxOverlap) {
    const kept = [paths[0]]
    const lengthOf = (edges) => [...edges].reduce((s, key) => s + (this.graph.edgeIndex.get(key)?.length || 0), 0)
    const edgeSet = (p) => new Set(p.path.slice(1).map((to, i) => edgeKey(p.path[i], to)))
    const keptSets = [edgeSet(paths[0])]
    for (const cand of paths.slice(1)) {
      if (kept.length >= k) break
      const set = edgeSet(cand)
      const total = lengthOf(set) || 1
      const tooSimilar = keptSets.some((ks) => lengthOf([...set].filter((e) => ks.has(e))) / total > maxOverlap)
      if (tooSimilar) continue
      kept.push(cand)
      keptSets.push(set)
    }
    return kept
  }

  routeDetails(path, departureTime) {
    const end = path[path.length - 1]
    let distance = 0
    let driveTime = 0
    let waitTime = 0
    const stops = []
    for (let i = 0; i < path.length - 1; i++) {
      const edge = this.graph.getEdge(path[i], path[i + 1])
      if (!edge) continue
      const t = departureTime + driveTime + waitTime
      const drive = this.graph.edgeTime(edge, t)
      const cost = this.edgeCost(path[i], path[i + 1], t, end)
      distance += edge.length
      driveTime += drive
      waitTime += cost - drive
      const signal = this.graph.signalEntered(path[i], path[i + 1])
      if (signal && this.graph.nodeSignal[end] !== signal) stops.push({ signal, wait: cost - drive, at: t + drive, group: Math.max(edge.group, 0) })
    }
    return { distance, driveTime, waitTime, totalTime: driveTime + waitTime, signals: stops.length, stops }
  }

  // Full road geometry for a node path.
  pathCoords(path) {
    const coords = []
    for (let i = 0; i < path.length - 1; i++) {
      const edge = this.graph.getEdge(path[i], path[i + 1])
      const pts = this.graph.edgeCoords(edge)
      coords.push(...(i ? pts.slice(1) : pts))
    }
    return coords
  }
}
