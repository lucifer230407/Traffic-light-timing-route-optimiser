import { useEffect, useLayoutEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { CHANDIGARH_BOUNDS } from '../engine/chandigarh.js'

// Rendering notes (smooth zoom/pan):
// - Signals, traffic and routes are drawn on <canvas> (one canvas per pane) instead of
//   hundreds of DOM markers; during zoom Leaflet scales each canvas with one GPU transform.
// - Traffic animates in its own requestAnimationFrame loop on its own canvas, so it never
//   repaints the signals or re-renders React, and it pauses while a zoom animation runs.
// - Signals are only restyled when their colour/selection actually changes.

// Map tiles. Defaults to the public OpenStreetMap tiles (darkened with CSS), which are fine
// for development but not for heavy production traffic. Set VITE_TILE_URL (and
// VITE_TILE_ATTRIBUTION) to a provider with an API key, e.g. MapTiler or Stadia; set
// VITE_TILE_DARK=1 if that style is already dark.
const OSM_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
const TILES = {
  url: import.meta.env.VITE_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  attribution: import.meta.env.VITE_TILE_ATTRIBUTION || OSM_ATTRIBUTION,
  dark: import.meta.env.VITE_TILE_DARK === '1',
}

const STATE_COLOR = { green: '#3FB950', yellow: '#E3A008', red: '#E05252' }
const ROUTE_COLOR = '#FFB780'
const KIND_LABEL = { roundabout: 'Roundabout', junction: 'Intersection', crossing: 'Signalised crossing' }
const VEHICLE_FPS = 30

function pinIcon(label, variant) {
  return L.divIcon({
    className: '',
    html: `<div class="tq-pin tq-pin-${variant}">${label}</div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
  })
}

const carIcon = L.divIcon({
  className: '',
  html: '<div class="tq-car"><span class="material-symbols-outlined">directions_car</span></div>',
  iconSize: [28, 28],
  iconAnchor: [14, 14],
})

// Marker size grows with zoom so the city overview isn't a solid blob.
function signalRadius(zoom, kind) {
  const base = zoom < 12.5 ? 3.5 : zoom < 14 ? 5 : zoom < 15.5 ? 6.5 : 8
  return kind === 'roundabout' ? base + 1.5 : kind === 'crossing' ? base - 1 : base
}

function signalStyle(tl, selected, zoom) {
  const color = STATE_COLOR[tl.state]
  const ring = tl.kind === 'roundabout'
  return {
    radius: signalRadius(zoom, tl.kind),
    color: selected ? '#FFB780' : ring ? color : '#141312',
    weight: selected ? 3 : ring ? 3 : 1.5,
    dashArray: tl.isManual ? '3 3' : null,
    fillColor: ring ? '#141312' : color,
    fillOpacity: ring ? 0.85 : 1,
  }
}

function tooltipHtml(tl) {
  const remaining = tl.timeRemaining == null ? 'manual' : `${tl.timeRemaining}s`
  const source = tl.osm ? 'signal mapped in OSM' : 'signal placed by TraffIQ'
  return `<b>${tl.name}</b><br>${KIND_LABEL[tl.kind]} · ${source}<br>${tl.state.toUpperCase()} · ${remaining}`
}

export default function MapView({
  network,
  lights,
  start,
  end,
  routes,
  selectedRoute,
  playback,
  selectedSignalId,
  focus,
  onMapClick,
  onStartMove,
  onEndMove,
  onSignalClick,
  rightInset = 0,
  bottomInset = 0,
}) {
  const containerRef = useRef(null)
  const mapRef = useRef(null)
  const renderers = useRef(null)
  const layers = useRef({ signals: new Map(), start: null, end: null, routes: [], car: null })
  const latest = useRef(new Map()) // signal id -> latest snapshot, read by tooltips
  const handlers = useRef({})
  const inset = useRef({ right: rightInset, bottom: bottomInset })
  useLayoutEffect(() => {
    inset.current = { right: rightInset, bottom: bottomInset }
    handlers.current = { onMapClick, onStartMove, onEndMove, onSignalClick }
  })
  const fitOptions = (maxZoom) => ({ paddingTopLeft: [24, 72], paddingBottomRight: [inset.current.right + 24, inset.current.bottom + 24], maxZoom })

  // Create the map once.
  useEffect(() => {
    const map = L.map(containerRef.current, {
      zoomControl: false,
      preferCanvas: true,
      zoomSnap: 0.25,
      zoomDelta: 0.5,
      wheelPxPerZoomLevel: 90,
      wheelDebounceTime: 20,
    }).fitBounds(CHANDIGARH_BOUNDS, fitOptions(14))
    L.control.zoom({ position: 'bottomleft' }).addTo(map)
    L.tileLayer(TILES.url, {
      attribution: TILES.attribution,
      maxZoom: 19,
      className: TILES.dark ? '' : 'tq-tiles',
      keepBuffer: 4,
      updateWhenZooming: false,
    }).addTo(map)

    // Layer order: routes < traffic < signals < pins/car (marker pane) < tooltips.
    for (const [name, z] of [['routes', 410], ['traffic', 420], ['signals', 430]]) map.createPane(name).style.zIndex = z
    map.getPane('traffic').style.pointerEvents = 'none'
    map.getPane('routes').style.pointerEvents = 'none'
    renderers.current = {
      routes: L.canvas({ pane: 'routes', padding: 0.3 }),
      traffic: L.canvas({ pane: 'traffic', padding: 0.3 }),
      signals: L.canvas({ pane: 'signals', padding: 0.3, tolerance: 6 }),
    }

    map.on('click', (e) => handlers.current.onMapClick?.(e.latlng.lat, e.latlng.lng))
    map.on('zoomend', () => {
      const zoom = map.getZoom()
      for (const marker of layers.current.signals.values()) marker.setRadius(signalRadius(zoom, marker.options.kind))
    })
    mapRef.current = map

    const ro = new ResizeObserver(() => map.invalidateSize({ pan: false }))
    ro.observe(containerRef.current)
    const current = layers.current
    return () => {
      ro.disconnect()
      map.remove()
      mapRef.current = null
      Object.assign(current, { signals: new Map(), start: null, end: null, routes: [], car: null })
    }
  }, [])

  // Background traffic: own canvas + animation loop, paused during zoom animations.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !network) return
    const dots = network.vehicles.map(() =>
      L.circleMarker([0, 0], {
        renderer: renderers.current.traffic,
        radius: 2.5,
        stroke: false,
        fillColor: '#90CEF2',
        fillOpacity: 0.85,
        interactive: false,
      }),
    )
    const place = () => {
      network.vehiclePositions().forEach((v, i) => {
        dots[i].setLatLng([v.lat, v.lon])
        dots[i].setStyle({ fillColor: v.waiting ? '#E05252' : '#90CEF2' })
      })
    }
    place()
    dots.forEach((d) => d.addTo(map))

    let zooming = false
    const onZoomStart = () => (zooming = true)
    const onZoomEnd = () => (zooming = false)
    map.on('zoomstart', onZoomStart)
    map.on('zoomend', onZoomEnd)

    let raf
    let last = performance.now()
    let acc = 0
    const frame = (now) => {
      raf = requestAnimationFrame(frame)
      const dt = Math.min((now - last) / 1000, 0.5)
      last = now
      acc += dt
      if (acc < 1 / VEHICLE_FPS) return
      network.stepVehicles(acc)
      acc = 0
      if (!zooming && !document.hidden) place()
    }
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      map.off('zoomstart', onZoomStart)
      map.off('zoomend', onZoomEnd)
      dots.forEach((d) => d.remove())
    }
  }, [network])

  // Signals: one canvas circle each, restyled only when state/selection changes.
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const zoom = map.getZoom()
    const markers = layers.current.signals
    for (const tl of lights) {
      latest.current.set(tl.id, tl)
      const selected = tl.id === selectedSignalId
      const key = `${tl.state}|${tl.isManual}|${selected}`
      let marker = markers.get(tl.id)
      if (!marker) {
        marker = L.circleMarker([tl.lat, tl.lon], { renderer: renderers.current.signals, kind: tl.kind, ...signalStyle(tl, selected, zoom) })
          .bindTooltip(() => tooltipHtml(latest.current.get(tl.id)), { direction: 'top', offset: [0, -8] })
          .on('click', (e) => {
            L.DomEvent.stopPropagation(e)
            handlers.current.onSignalClick?.(tl.id)
          })
          .addTo(map)
        marker._key = key
        markers.set(tl.id, marker)
      } else if (marker._key !== key) {
        marker._key = key
        marker.setStyle(signalStyle(tl, selected, map.getZoom()))
        if (selected) marker.bringToFront()
      }
      if (marker.isTooltipOpen()) marker.setTooltipContent(tooltipHtml(tl))
    }
  }, [lights, selectedSignalId])

  // Start / destination pins.
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const sync = (key, point, label, variant, onMove) => {
      const existing = layers.current[key]
      if (!point) {
        if (existing) map.removeLayer(existing)
        layers.current[key] = null
        return
      }
      if (existing) {
        existing.setLatLng([point.lat, point.lon])
        return
      }
      const m = L.marker([point.lat, point.lon], { icon: pinIcon(label, variant), draggable: true, zIndexOffset: 1000 }).addTo(map)
      m.on('dragend', () => {
        const p = m.getLatLng()
        handlers.current[onMove]?.(p.lat, p.lng)
      })
      layers.current[key] = m
    }
    sync('start', start, 'S', 'start', 'onStartMove')
    sync('end', end, 'E', 'end', 'onEndMove')
  }, [start, end])

  // Route polylines (canvas): alternatives dashed, chosen route highlighted on top.
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    layers.current.routes.forEach((l) => map.removeLayer(l))
    layers.current.routes = []
    if (!routes.length) return
    const renderer = renderers.current.routes
    const add = (latlngs, style) => layers.current.routes.push(L.polyline(latlngs, { renderer, interactive: false, smoothFactor: 1.5, ...style }).addTo(map))

    routes.forEach((r, i) => {
      if (i !== selectedRoute) add(r.coords, { color: '#A08D81', weight: 4, opacity: 0.55, dashArray: '6 10' })
    })
    const chosen = routes[selectedRoute]
    if (chosen) {
      // Dashed connectors from the clicked points to where the route joins the road network.
      if (start) add([[start.lat, start.lon], chosen.coords[0]], { color: ROUTE_COLOR, weight: 2, opacity: 0.7, dashArray: '2 6' })
      if (end) add([[end.lat, end.lon], chosen.coords[chosen.coords.length - 1]], { color: ROUTE_COLOR, weight: 2, opacity: 0.7, dashArray: '2 6' })
      add(chosen.coords, { color: ROUTE_COLOR, weight: 12, opacity: 0.18 })
      add(chosen.coords, { color: ROUTE_COLOR, weight: 5, opacity: 0.95, lineCap: 'round', lineJoin: 'round' })
    }
  }, [routes, selectedRoute, start, end])

  // Fit the view only when the set of paths changes, not on every re-plan.
  const routesKey = routes.map((r) => r.path.join(',')).join('|')
  const fittedKey = useRef('')
  useEffect(() => {
    const map = mapRef.current
    if (!map || !routes.length || fittedKey.current === routesKey) return
    fittedKey.current = routesKey
    const bounds = L.latLngBounds(routes.flatMap((r) => r.coords))
    if (start) bounds.extend([start.lat, start.lon])
    if (end) bounds.extend([end.lat, end.lon])
    map.flyToBounds(bounds, { ...fitOptions(16), duration: 0.6 })
  }, [routes, routesKey, start, end])

  // Playback vehicle.
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    if (!playback) {
      if (layers.current.car) map.removeLayer(layers.current.car)
      layers.current.car = null
      return
    }
    if (!layers.current.car) {
      layers.current.car = L.marker([playback.lat, playback.lon], { icon: carIcon, interactive: false, zIndexOffset: 2000 }).addTo(map)
    } else {
      layers.current.car.setLatLng([playback.lat, playback.lon])
    }
    const el = layers.current.car.getElement()?.firstElementChild
    if (el) el.classList.toggle('is-waiting', Boolean(playback.waiting))
  }, [playback])

  useEffect(() => {
    const map = mapRef.current
    if (focus && map) map.flyTo([focus.lat, focus.lon], Math.max(map.getZoom(), 16), { duration: 0.5 })
  }, [focus])

  return <div ref={containerRef} className="absolute inset-0 z-0 bg-dark-background" />
}
