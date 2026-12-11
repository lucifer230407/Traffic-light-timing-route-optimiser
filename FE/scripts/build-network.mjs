#!/usr/bin/env node
// Builds FE/src/data/chandigarh-network.json from OpenStreetMap.
//
//   node scripts/build-network.mjs                              # download from Overpass, then build
//   node scripts/build-network.mjs roads.json places.json         # build from saved Overpass responses
//
// Road graph: Chandigarh's major roads (trunk → tertiary, links, unclassified), split at
// junctions, respecting one-way streets and roundabouts. Every intersection where three
// or more road arms meet becomes one signal; roundabout rings and dual-carriageway
// crossings are clustered so each physical intersection gets a single controller.
// Slip-lane merges (a *_link joining a through road) are not treated as intersections.
// Intersections are named from OSM junction names, crossing road names, or nearby sectors.
// Data © OpenStreetMap contributors, ODbL.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { encodePolyline } from '../src/engine/polyline.js'

const OUT = resolve(dirname(fileURLToPath(import.meta.url)), '../src/data/chandigarh-network.json')
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter']
const ROAD_CLASSES = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link']
const QUERY = `[out:json][timeout:180];
area["boundary"="administrative"]["name"="Chandigarh"]["admin_level"~"^(4|5|6)$"]->.a;
(
  way["highway"~"^(${ROAD_CLASSES.join('|')})$"](area.a);
  node["highway"="traffic_signals"](area.a);
);
out body;
>;
out skel qt;`
const PLACES_QUERY = `[out:json][timeout:120];
area["boundary"="administrative"]["name"="Chandigarh"]["admin_level"~"^(4|5|6)$"]->.a;
node["place"~"^(suburb|neighbourhood|quarter|village)$"](area.a);
out tags center;`

// Urban free-flow speeds (km/h) by road class.
const SPEED = { motorway: 60, trunk: 45, primary: 40, secondary: 35, tertiary: 30, unclassified: 25 }
const LINK_SPEED = 25
const ROUNDABOUT_SPEED = 20
// Road classes stored per edge (index into this list); lower = more important.
const CLASSES = ['trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'link', 'roundabout']
const CLUSTER_RADIUS_M = 40 // junction nodes closer than this belong to one intersection
const SIGNAL_SNAP_M = 60 // OSM signal nodes within this of an intersection mark it as mapped

function haversine(a, b) {
  const R = 6371000
  const toRad = Math.PI / 180
  const dLat = (b[0] - a[0]) * toRad
  const dLon = (b[1] - a[1]) * toRad
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * toRad) * Math.cos(b[0] * toRad) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

async function download(query) {
  for (let attempt = 1; attempt <= 6; attempt++) {
    for (const url of OVERPASS) {
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'traffiq-network-build/1.0' },
          body: new URLSearchParams({ data: query }),
        })
        if (res.ok) {
          const json = await res.json()
          if (json.elements?.length > 10) return json
        }
        console.warn(`Overpass ${url} attempt ${attempt}: HTTP ${res.status}`)
      } catch (err) {
        console.warn(`Overpass ${url} attempt ${attempt}: ${err.message}`)
      }
    }
    await new Promise((r) => setTimeout(r, attempt * 15000))
  }
  throw new Error('Overpass API unavailable; try again later or pass a saved response file.')
}

class UnionFind {
  constructor() {
    this.parent = new Map()
  }
  find(x) {
    if (!this.parent.has(x)) this.parent.set(x, x)
    let r = x
    while (this.parent.get(r) !== r) r = this.parent.get(r)
    while (this.parent.get(x) !== r) {
      const next = this.parent.get(x)
      this.parent.set(x, r)
      x = next
    }
    return r
  }
  union(a, b) {
    const ra = this.find(a)
    const rb = this.find(b)
    if (ra !== rb) this.parent.set(ra, rb)
  }
}

// Iterative Tarjan: returns the node set of the largest strongly connected component.
function largestScc(nodeIds, out) {
  let index = 0
  const idx = new Map()
  const low = new Map()
  const onStack = new Set()
  const stack = []
  let best = []
  for (const root of nodeIds) {
    if (idx.has(root)) continue
    const work = [[root, 0]]
    idx.set(root, index)
    low.set(root, index++)
    stack.push(root)
    onStack.add(root)
    while (work.length) {
      const frame = work[work.length - 1]
      const [v, i] = frame
      const nbrs = out.get(v) || []
      if (i < nbrs.length) {
        frame[1]++
        const w = nbrs[i].to
        if (!idx.has(w)) {
          idx.set(w, index)
          low.set(w, index++)
          stack.push(w)
          onStack.add(w)
          work.push([w, 0])
        } else if (onStack.has(w)) low.set(v, Math.min(low.get(v), idx.get(w)))
      } else {
        work.pop()
        if (work.length) {
          const parent = work[work.length - 1][0]
          low.set(parent, Math.min(low.get(parent), low.get(v)))
        }
        if (low.get(v) === idx.get(v)) {
          const comp = []
          let w
          do {
            w = stack.pop()
            onStack.delete(w)
            comp.push(w)
          } while (w !== v)
          if (comp.length > best.length) best = comp
        }
      }
    }
  }
  return new Set(best)
}

function build(osm, placesOsm) {
  const nodes = new Map()
  const ways = []
  for (const el of osm.elements) {
    if (el.type === 'node') nodes.set(el.id, { lat: el.lat, lon: el.lon, tags: el.tags || nodes.get(el.id)?.tags })
    else if (el.type === 'way' && ROAD_CLASSES.includes(el.tags?.highway) && el.tags.area !== 'yes') ways.push(el)
  }
  const signalNodes = [...nodes.entries()].filter(([, n]) => n.tags?.highway === 'traffic_signals')

  // 1. Junction nodes: shared by two or more ways, way endpoints, or signal nodes.
  const usage = new Map()
  for (const w of ways) for (const id of new Set(w.nodes)) usage.set(id, (usage.get(id) || 0) + 1)
  const isJunction = (id, w, i) => usage.get(id) > 1 || i === 0 || i === w.nodes.length - 1 || nodes.get(id)?.tags?.highway === 'traffic_signals'

  // 2. Split ways at junctions into directed edges with geometry.
  const out = new Map()
  const names = []
  const nameIndex = new Map()
  const nameId = (n) => {
    if (!n) return -1
    if (!nameIndex.has(n)) {
      nameIndex.set(n, names.length)
      names.push(n)
    }
    return nameIndex.get(n)
  }
  const addEdge = (from, to, edge) => {
    if (from === to) return
    const list = out.get(from) || []
    const existing = list.find((e) => e.to === to)
    if (existing && existing.time <= edge.time) return
    if (existing) list.splice(list.indexOf(existing), 1)
    list.push({ to, ...edge })
    out.set(from, list)
  }
  const roundaboutWays = []
  for (const w of ways) {
    const t = w.tags
    const roundabout = t.junction === 'roundabout' || t.junction === 'circular'
    if (roundabout) roundaboutWays.push(w)
    const oneway = roundabout || ['yes', 'true', '1'].includes(t.oneway) ? 1 : t.oneway === '-1' ? -1 : 0
    const base = t.highway.replace('_link', '')
    const kmh = roundabout ? ROUNDABOUT_SPEED : t.highway.endsWith('_link') ? LINK_SPEED : SPEED[base] || 25
    let seg = [w.nodes[0]]
    for (let i = 1; i < w.nodes.length; i++) {
      seg.push(w.nodes[i])
      if (!isJunction(w.nodes[i], w, i)) continue
      const coords = seg.map((id) => [nodes.get(id).lat, nodes.get(id).lon])
      let length = 0
      for (let k = 1; k < coords.length; k++) length += haversine(coords[k - 1], coords[k])
      const link = t.highway.endsWith('_link')
      const cls = roundabout ? 6 : link ? 5 : Math.max(0, CLASSES.indexOf(base === 'motorway' ? 'trunk' : base))
      const edge = { length, time: length / (kmh / 3.6), name: nameId(t.name), link, cls, coords }
      const a = seg[0]
      const b = seg[seg.length - 1]
      if (oneway >= 0) addEdge(a, b, edge)
      if (oneway <= 0) addEdge(b, a, { ...edge, coords: [...coords].reverse() })
      seg = [w.nodes[i]]
    }
  }

  // 3. Keep the largest strongly connected component so every node can reach every other.
  const keep = largestScc([...out.keys()], out)
  for (const id of [...out.keys()]) {
    if (!keep.has(id)) out.delete(id)
    else out.set(id, out.get(id).filter((e) => keep.has(e.to)))
  }

  // 4. Cluster intersections.
  const nbrs = new Map() // undirected neighbours over through roads (slip lanes excluded)
  for (const [from, list] of out) {
    for (const e of list) {
      if (e.link) continue
      if (!nbrs.has(from)) nbrs.set(from, new Set())
      if (!nbrs.has(e.to)) nbrs.set(e.to, new Set())
      nbrs.get(from).add(e.to)
      nbrs.get(e.to).add(from)
    }
  }
  const uf = new UnionFind()
  const roundaboutMember = new Set()
  for (const w of roundaboutWays) {
    const members = w.nodes.filter((id) => keep.has(id))
    for (const id of members) {
      roundaboutMember.add(id)
      uf.union(members[0], id)
    }
  }
  const candidates = [...keep].filter((id) => nbrs.get(id)?.size >= 3 || roundaboutMember.has(id))
  const cell = (lat, lon) => `${Math.floor(lat / 0.0005)}:${Math.floor(lon / 0.0005)}`
  const grid = new Map()
  for (const id of candidates) {
    const n = nodes.get(id)
    const k = cell(n.lat, n.lon)
    if (!grid.has(k)) grid.set(k, [])
    grid.get(k).push(id)
  }
  for (const id of candidates) {
    const n = nodes.get(id)
    const [ci, cj] = cell(n.lat, n.lon).split(':').map(Number)
    for (let di = -1; di <= 1; di++)
      for (let dj = -1; dj <= 1; dj++)
        for (const other of grid.get(`${ci + di}:${cj + dj}`) || []) {
          if (other !== id && haversine([n.lat, n.lon], [nodes.get(other).lat, nodes.get(other).lon]) <= CLUSTER_RADIUS_M) uf.union(id, other)
        }
  }
  const clusters = new Map()
  for (const id of candidates) {
    const root = uf.find(id)
    if (!clusters.has(root)) clusters.set(root, [])
    clusters.get(root).push(id)
  }

  // Sector / village centroids for naming: "Sector 17/22" style, as locals describe junctions.
  const places = (placesOsm?.elements || [])
    .filter((p) => p.tags?.name && p.tags.place)
    .map((p) => ({ name: p.tags.name, at: [p.lat ?? p.center.lat, p.lon ?? p.center.lon] }))
  const nearbyPlaces = (lat, lon) => {
    const ranked = places
      .map((p) => ({ ...p, d: haversine([lat, lon], p.at) }))
      .sort((a, b) => a.d - b.d)
    const close = ranked.filter((p) => p.d < 900).slice(0, 2)
    if (!close.length) return ranked[0] && ranked[0].d < 3000 ? `near ${ranked[0].name}` : null
    const sectors = close.filter((p) => /^Sector \w+$/.test(p.name)).map((p) => p.name.replace('Sector ', ''))
    const byNumber = (x, y) => parseInt(x, 10) - parseInt(y, 10) || x.localeCompare(y)
    if (sectors.length === close.length) return `Sector ${sectors.sort(byNumber).join('/')}`
    return close.map((p) => p.name).join(' / ')
  }

  // 5. Re-index graph nodes.
  const ids = [...keep].sort((a, b) => a - b)
  const index = new Map(ids.map((id, i) => [id, i]))
  const round = (v) => Math.round(v * 1e6) / 1e6

  const signals = []
  for (const members of clusters.values()) {
    const set = new Set(members)
    const arms = new Set()
    const armNames = new Map()
    for (const m of members) {
      for (const e of out.get(m) || []) {
        if (set.has(e.to) || e.link) continue
        arms.add(`${m}>${e.to}`)
        if (e.name >= 0) armNames.set(names[e.name], (armNames.get(names[e.name]) || 0) + 1)
      }
      for (const nb of nbrs.get(m) || []) if (!set.has(nb)) arms.add(`${nb}>${m}`)
    }
    const armCount = new Set([...arms].map((a) => a.split('>').find((x) => !set.has(Number(x))))).size
    const roundabout = members.some((m) => roundaboutMember.has(m))
    const lat = members.reduce((s, m) => s + nodes.get(m).lat, 0) / members.length
    const lon = members.reduce((s, m) => s + nodes.get(m).lon, 0) / members.length
    const mappedSignal = signalNodes.some(([, s]) => haversine([lat, lon], [s.lat, s.lon]) <= SIGNAL_SNAP_M)
    if (armCount < 3 && !mappedSignal) continue

    const rawRoundabout = roundaboutWays.find((w) => w.tags.name && w.nodes.some((n) => set.has(n)))?.tags.name
    const roundaboutName = rawRoundabout?.replace(/^Junc[a-z]*\b/i, 'Junction')
    const nodeName = members.map((m) => nodes.get(m).tags?.name).find(Boolean)
    const roads = [...armNames.entries()].sort((a, b) => b[1] - a[1]).map(([n]) => n).filter((n) => !/^junc/i.test(n))
    const near = nearbyPlaces(lat, lon)
    const where = roads.length >= 2 ? `${roads[0]} × ${roads[1]}` : roads.length ? `${roads[0]}, ${near || 'Chandigarh'}` : near
    const label =
      nodeName ||
      (roundaboutName && !/^Junction\b/.test(roundaboutName) ? roundaboutName : null) ||
      (roundaboutName ? `${roundaboutName} · ${where || 'Chandigarh'}` : null) ||
      where ||
      'Junction'
    signals.push({
      id: `j${Math.min(...members)}`,
      name: label,
      kind: roundabout ? 'roundabout' : 'junction',
      osm: mappedSignal,
      lat: round(lat),
      lon: round(lon),
      nodes: members.map((m) => index.get(m)).sort((a, b) => a - b),
    })
  }
  // OSM-mapped signals that aren't at an intersection (e.g. mid-block pedestrian crossings).
  const covered = new Set(signals.flatMap((s) => s.nodes))
  for (const [id, s] of signalNodes) {
    if (!keep.has(id) || covered.has(index.get(id))) continue
    if (signals.some((sig) => haversine([sig.lat, sig.lon], [s.lat, s.lon]) <= SIGNAL_SNAP_M)) continue
    const road = (out.get(id) || []).map((e) => names[e.name]).find(Boolean)
    signals.push({ id: `j${id}`, name: road ? `${road} crossing` : 'Signalised crossing', kind: 'crossing', osm: true, lat: round(s.lat), lon: round(s.lon), nodes: [index.get(id)] })
  }
  signals.sort((a, b) => b.lat - a.lat || a.lon - b.lon)

  // Disambiguate duplicate names ("Madhya Marg × Jan Marg (2)").
  const seen = new Map()
  for (const s of signals) {
    const n = (seen.get(s.name) || 0) + 1
    seen.set(s.name, n)
    if (n > 1) s.name = `${s.name} (${n})`
  }

  // 6. Two-phase signals: split each intersection's approaches into a main-road group (0)
  // and a cross-road group (1) by direction. The axis is the most important approach road;
  // approaches within 45° of it (either way) share its phase.
  const bearing = (a, b) => {
    const toRad = Math.PI / 180
    const y = Math.sin((b[1] - a[1]) * toRad) * Math.cos(b[0] * toRad)
    const x = Math.cos(a[0] * toRad) * Math.sin(b[0] * toRad) - Math.sin(a[0] * toRad) * Math.cos(b[0] * toRad) * Math.cos((b[1] - a[1]) * toRad)
    return (Math.atan2(y, x) * 180) / Math.PI
  }
  const axisDiff = (a, b) => {
    const d = Math.abs((((a - b) % 180) + 180) % 180)
    return Math.min(d, 180 - d)
  }
  const memberOf = new Map()
  for (const sig of signals) for (const n of sig.nodes) memberOf.set(ids[n], sig)
  const approaches = new Map() // signal id -> [{from, to, cls, bearing}]
  for (const [from, list] of out) {
    for (const e of list) {
      const sig = memberOf.get(e.to)
      if (!sig || memberOf.get(from) === sig) continue
      const c = e.coords
      const b = bearing(c[Math.max(0, c.length - 2)], c[c.length - 1])
      if (!approaches.has(sig.id)) approaches.set(sig.id, [])
      approaches.get(sig.id).push({ key: `${from}>${e.to}`, cls: e.cls === 5 ? 4.5 : e.cls === 6 ? 3 : e.cls, bearing: b })
    }
  }
  const approachGroup = new Map()
  for (const sig of signals) {
    const list = approaches.get(sig.id) || []
    if (!list.length) {
      sig.ranks = [3, -1]
      continue
    }
    const axis = [...list].sort((a, b) => a.cls - b.cls)[0].bearing
    const best = [Infinity, Infinity]
    for (const a of list) {
      const g = sig.kind === 'crossing' || axisDiff(a.bearing, axis) <= 45 ? 0 : 1
      approachGroup.set(a.key, g)
      best[g] = Math.min(best[g], a.cls)
    }
    sig.ranks = best.map((r) => (Number.isFinite(r) ? r : -1))
  }

  const edges = []
  for (const [from, list] of out) {
    for (const e of list) {
      const group = approachGroup.get(`${from}>${e.to}`) ?? -1
      edges.push([index.get(from), index.get(e.to), Math.round(e.length), Math.round(e.time * 10) / 10, e.name, encodePolyline(e.coords), e.cls, group])
    }
  }
  const lats = ids.map((id) => nodes.get(id).lat)
  const lons = ids.map((id) => nodes.get(id).lon)

  return {
    meta: {
      source: 'OpenStreetMap contributors (ODbL), via Overpass API',
      osmTimestamp: osm.osm3s?.timestamp_osm_base ?? null,
      bounds: [[Math.min(...lats), Math.min(...lons)], [Math.max(...lats), Math.max(...lons)]],
      counts: {
        nodes: ids.length,
        edges: edges.length,
        signals: signals.length,
        roundabouts: signals.filter((s) => s.kind === 'roundabout').length,
        osmMappedSignals: signals.filter((s) => s.osm).length,
      },
    },
    classes: CLASSES,
    names,
    nodes: ids.map((id) => [round(nodes.get(id).lat), round(nodes.get(id).lon)]),
    edges,
    signals,
  }
}

const [roadsFile, placesFile] = process.argv.slice(2)
const osm = roadsFile ? JSON.parse(readFileSync(roadsFile, 'utf8')) : await download(QUERY)
const placesOsm = placesFile ? JSON.parse(readFileSync(placesFile, 'utf8')) : roadsFile ? null : await download(PLACES_QUERY)
const network = build(osm, placesOsm)
mkdirSync(dirname(OUT), { recursive: true })
writeFileSync(OUT, JSON.stringify(network))
console.log(`Wrote ${OUT}`)
console.log(network.meta)
