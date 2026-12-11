import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Icon, PulseDot } from '../components/Shared.jsx'
import NETWORK from '../engine/chandigarh.js'
import { SignalNetwork } from '../engine/network.js'
import { TimeDependentRouter } from '../engine/routing.js'
import { api, session } from '../lib/api.js'
import { ROUTES, linkProps } from '../lib/router.js'
import AuthDialog from './AuthDialog.jsx'
import MapView from './MapView.jsx'
import { MetricsPanel, RoutePanel, SignalsPanel } from './panels.jsx'
import { PRESETS } from './constants.js'
import { useLiveNetwork, usePlayback } from './useSimulation.js'
import { Button } from './ui.jsx'

const TABS = [
  { id: 'route', label: 'Route', icon: 'route' },
  { id: 'signals', label: 'Signals', icon: 'traffic' },
  { id: 'metrics', label: 'Metrics', icon: 'monitoring' },
]

const SYNC_LABEL = {
  guest: { text: 'Guest · changes stay in this tab', tone: 'text-dark-on-surface-variant' },
  loading: { text: 'Loading your signal plan…', tone: 'text-dark-on-surface-variant' },
  saved: { text: 'Saved to your account', tone: 'text-[#3FB950]' },
  unsaved: { text: 'Unsaved changes', tone: 'text-dark-primary' },
  saving: { text: 'Saving…', tone: 'text-dark-primary' },
  error: { text: 'Save failed', tone: 'text-dark-error' },
  offline: { text: 'API offline · working locally', tone: 'text-dark-error' },
}

const EMPTY_PLAN = { routes: [], baseline: null, error: '', snap: null }

// Snap both points onto the nearest main road, then find the fastest route for the chosen
// departure time, two genuinely different alternatives, and what a signal-blind navigator
// would have picked.
function computeRoutes(network, router, start, end, departAt) {
  const graph = network.graph
  const { start: from, end: to, startSnap, endSnap } = graph.setTripEndpoints(start, end)
  const departure = departAt ?? Date.now() / 1000
  const found = router.alternativeRoutes(from, to, departure, 3)
  if (!found.length) return { ...EMPTY_PLAN, error: 'No route available. A signal held on red may be blocking every path.' }
  const routes = found.map(({ path }) => ({
    path,
    departure,
    coords: router.pathCoords(path),
    details: router.routeDetails(path, departure),
  }))
  const blind = router.signalBlindRoute(from, to, departure)
  const baseline = blind && {
    sameAsOptimal: blind.path.join(',') === found[0].path.join(','),
    details: router.routeDetails(blind.path, departure),
  }
  return { routes, baseline, error: '', snap: { start: startSnap.distance, end: endSnap.distance } }
}

// Trip in the address bar: ?from=lat,lon&to=lat,lon[&at=epoch][&trip=preset]
const fmtPoint = (p) => `${p.lat.toFixed(5)},${p.lon.toFixed(5)}`
function parsePoint(text) {
  const [lat, lon] = (text || '').split(',').map(Number)
  return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null
}
function tripFromUrl() {
  const q = new URLSearchParams(window.location.search)
  const preset = PRESETS.find((p) => p.id === q.get('trip'))
  const at = Number(q.get('at'))
  if (preset) return { start: preset.start, end: preset.end, preset: preset.id, departAt: at > 0 ? at : null }
  const start = parsePoint(q.get('from'))
  const end = parsePoint(q.get('to'))
  return start && end ? { start, end, preset: '', departAt: at > 0 ? at : null } : null
}
function writeTripUrl(start, end, preset, departAt) {
  const q = new URLSearchParams()
  if (preset) q.set('trip', preset)
  else if (start && end) {
    q.set('from', fmtPoint(start))
    q.set('to', fmtPoint(end))
  }
  if (departAt && (preset || (start && end))) q.set('at', String(Math.round(departAt)))
  const search = q.toString()
  const url = `${window.location.pathname}${search ? `?${search}` : ''}`
  if (url !== `${window.location.pathname}${window.location.search}`) window.history.replaceState(null, '', url)
}

function SignalSearch({ signals, onPick }) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const q = query.trim().toLowerCase()
  const matches = q ? signals.filter((s) => s.name.toLowerCase().includes(q)).slice(0, 8) : []
  const pick = (s) => {
    onPick(s.id)
    setQuery(s.name)
    setOpen(false)
  }
  return (
    <div className="absolute top-4 left-4 z-20 w-[min(22rem,calc(100%-2rem))]">
      <div className="relative">
        <Icon name="search" className="pointer-events-none absolute z-10 left-3 top-1/2 -translate-y-1/2 text-[18px] text-dark-on-surface-variant" />
        <input
          type="search"
          role="combobox"
          aria-label="Find a junction on the map"
          aria-expanded={open && matches.length > 0}
          aria-controls="signal-search-results"
          aria-activedescendant={open && matches[active] ? `signal-opt-${matches[active].id}` : undefined}
          value={query}
          placeholder="Find a junction, road or sector…"
          onChange={(e) => {
            setQuery(e.target.value)
            setActive(0)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (!matches.length) return
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setActive((i) => (i + 1) % matches.length)
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              setActive((i) => (i - 1 + matches.length) % matches.length)
            } else if (e.key === 'Enter') pick(matches[active])
            else if (e.key === 'Escape') setOpen(false)
          }}
          className="w-full rounded-full bg-dark-surface-container/95 backdrop-blur border border-dark-outline-variant text-dark-on-surface placeholder:text-dark-on-surface-variant/70 pl-9 pr-3 py-2.5 font-body text-[14px] shadow-lg focus:border-dark-primary focus:ring-dark-primary"
        />
      </div>
      {open && matches.length > 0 && (
        <ul id="signal-search-results" role="listbox" className="mt-2 rounded-lg bg-dark-surface-container border border-dark-outline-variant shadow-xl overflow-hidden">
          {matches.map((s, i) => (
            <li
              key={s.id}
              id={`signal-opt-${s.id}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault()
                pick(s)
              }}
              onMouseEnter={() => setActive(i)}
              className={`px-3 py-2 cursor-pointer font-body text-[14px] flex items-center gap-2 ${i === active ? 'bg-dark-surface-container-high text-dark-on-surface' : 'text-dark-on-surface-variant'}`}
            >
              <Icon name={s.kind === 'roundabout' ? 'roundabout_right' : 'traffic'} className="text-[16px] text-dark-primary" />
              <span className="truncate">{s.name}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default function Dashboard() {
  const [network] = useState(() => new SignalNetwork(NETWORK))
  const router = useMemo(() => new TimeDependentRouter(network.graph), [network])
  const { lights, vehicles, refresh } = useLiveNetwork(network)

  const [tab, setTab] = useState('route')
  const [panelOpen, setPanelOpen] = useState(true)
  const [user, setUser] = useState(() => session.user())
  const [auth, setAuth] = useState({ open: false, mode: 'login' })
  const [sync, setSync] = useState(() => (session.user() ? 'loading' : 'guest'))
  const [dirty, setDirty] = useState(0)

  const [initialTrip] = useState(tripFromUrl)
  const [start, setStart] = useState(initialTrip?.start ?? null)
  const [end, setEnd] = useState(initialTrip?.end ?? null)
  const [preset, setPreset] = useState(initialTrip?.preset ?? '')
  const [departAt, setDepartAt] = useState(initialTrip?.departAt ?? null) // null = leave now
  const [plan, setPlan] = useState(EMPTY_PLAN)
  const { routes, baseline, error: routeError } = plan
  const [notice, setNotice] = useState('')
  const [selectedRoute, setSelectedRoute] = useState(0)
  const [selectedSignal, setSelectedSignal] = useState(null)
  const [focus, setFocus] = useState(null)

  const activeRoute = routes[selectedRoute] ?? routes[0] ?? null
  const playback = usePlayback(network, activeRoute)

  // During trip playback the map runs on the trip's clock; repaint signals as it advances.
  const lastPaint = useRef(0)
  useEffect(() => {
    if (playback.clock == null) return
    const now = performance.now()
    if (now - lastPaint.current < 250) return
    lastPaint.current = now
    refresh()
  }, [playback.clock, refresh])

  const findRoute = useCallback(
    (s = start, e = end, at = departAt) => {
      if (!s || !e) return
      setPlan(computeRoutes(network, router, s, e, at))
      setSelectedRoute(0)
    },
    [network, router, start, end, departAt],
  )

  // Plan the trip from a shared link once, on first load.
  const loadedTrip = useRef(false)
  useEffect(() => {
    if (loadedTrip.current || !initialTrip) return
    loadedTrip.current = true
    findRoute(initialTrip.start, initialTrip.end, initialTrip.departAt)
  }, [initialTrip, findRoute])

  useEffect(() => {
    writeTripUrl(start, end, preset, departAt)
  }, [start, end, preset, departAt])

  useEffect(() => {
    if (!notice) return
    const id = setTimeout(() => setNotice(''), 4000)
    return () => clearTimeout(id)
  }, [notice])

  // Re-plan the current trip from async callbacks (e.g. after a saved plan loads).
  const replan = useRef(() => {})
  useLayoutEffect(() => {
    replan.current = () => start && end && findRoute()
  })

  // Load the signed-in operator's saved plan from CE-2.
  const loadPlan = useCallback(async () => {
    setSync('loading')
    try {
      const { user: fresh } = await api.me()
      setUser(fresh)
      const { signals } = await api.loadSignals()
      network.applyFromApi(signals)
      refresh()
      replan.current()
      setSync('saved')
    } catch (err) {
      if (err.status === 401) {
        setUser(null)
        setSync('guest')
      } else {
        setSync('offline')
      }
    }
  }, [network, refresh])

  useEffect(() => {
    if (session.user()) loadPlan()
  }, [loadPlan])

  // Debounced autosave for signed-in operators.
  useEffect(() => {
    if (!dirty || !user) return
    setSync('unsaved')
    const id = setTimeout(async () => {
      setSync('saving')
      try {
        await api.saveSignals(network.toApi())
        setSync('saved')
      } catch (err) {
        if (err.status === 401) {
          setUser(null)
          setSync('guest')
          setAuth({ open: true, mode: 'login' })
        } else setSync(err.status === 0 ? 'offline' : 'error')
      }
    }, 700)
    return () => clearTimeout(id)
  }, [dirty, user, network])

  // Any signal change re-plans the current trip against the new timings.
  const afterSignalChange = useCallback(() => {
    refresh()
    setDirty((n) => n + 1)
    if (start && end) findRoute()
  }, [refresh, findRoute, start, end])

  const handleMapClick = useCallback(
    (lat, lon) => {
      setPreset('')
      if (!start) {
        setStart({ lat, lon })
        return
      }
      const next = { lat, lon }
      setEnd(next)
      findRoute(start, next)
    },
    [start, findRoute],
  )

  function applyPreset(id) {
    const p = PRESETS.find((x) => x.id === id)
    if (!p) return
    setPreset(id)
    setStart(p.start)
    setEnd(p.end)
    setTab('route')
    findRoute(p.start, p.end)
  }

  function clearTrip() {
    setStart(null)
    setEnd(null)
    setPreset('')
    setPlan(EMPTY_PLAN)
  }

  function changeDeparture(at) {
    setDepartAt(at)
    if (start && end) findRoute(start, end, at)
  }

  function optimizeCorridor() {
    if (!activeRoute) return
    const changed = network.optimizeCorridor(activeRoute.path, activeRoute.departure)
    setNotice(changed.length ? `Retimed ${changed.length} signals so this trip meets green at each one.` : 'No signals on this route can be retimed.')
    afterSignalChange()
  }

  async function shareTrip() {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setNotice('Link to this trip copied.')
    } catch {
      setNotice(window.location.href)
    }
  }

  function swapTrip() {
    setStart(end)
    setEnd(start)
    findRoute(end, start)
  }

  function selectSignal(id) {
    setSelectedSignal(id)
    if (!id) return
    setTab('signals')
    setPanelOpen(true)
    const s = network.graph.signalById.get(id)
    setFocus({ lat: s.lat, lon: s.lon, at: Date.now() })
  }

  function bulk(action) {
    network[action]()
    afterSignalChange()
  }

  function signIn(u) {
    setUser(u)
    setAuth((a) => ({ ...a, open: false }))
    loadPlan()
  }

  function signOut() {
    session.clear()
    setUser(null)
    setSync('guest')
    network.resetAll()
    afterSignalChange()
    setDirty(0)
  }

  const syncInfo = SYNC_LABEL[sync]
  const hint = !start ? 'Click the map to set your start point' : !end ? 'Now click the map to set your destination' : null

  return (
    <div className="h-dvh flex flex-col bg-dark-background text-dark-on-surface overflow-hidden">
      <header className="relative z-20 flex items-center justify-between gap-3 px-4 md:px-6 h-16 border-b border-dark-outline-variant/50 bg-dark-surface-container-lowest">
        <div className="flex items-center gap-3 min-w-0">
          <a {...linkProps(ROUTES.home)} className="flex items-center gap-2 rounded-full px-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-dark-primary" aria-label="Traffiq home">
            <span className="font-display italic text-headline-md text-dark-on-surface">Traffiq</span>
            <span className="w-2 h-2 rounded-full bg-accent" aria-hidden="true" />
          </a>
          <span className="hidden sm:inline-flex items-center gap-2 rounded-full bg-dark-surface-container-high border border-dark-outline-variant/50 px-3 py-1">
            <PulseDot />
            <span className="font-label text-label-sm uppercase">Chandigarh · live</span>
          </span>
          <span className="hidden lg:inline font-mono text-[12px] text-dark-on-surface-variant tabular-nums">
            {NETWORK.meta.counts.signals} signalised intersections · {NETWORK.meta.counts.roundabouts} roundabouts
          </span>
        </div>

        <div className={`hidden md:flex items-center gap-1.5 font-label text-[12px] ${syncInfo.tone}`} role="status">
          <Icon name={sync === 'saved' ? 'cloud_done' : sync === 'offline' || sync === 'error' ? 'cloud_off' : 'cloud'} className="text-[18px]" />
          {syncInfo.text}
        </div>

        <div className="flex items-center gap-2">
          {user ? (
            <>
              <span className="w-8 h-8 rounded-full grid place-items-center bg-dark-primary text-dark-on-primary font-label font-bold" aria-hidden="true">
                {user.name.charAt(0).toUpperCase()}
              </span>
              <span className="hidden sm:block font-label text-label-lg max-w-[12rem] truncate">{user.name}</span>
              <Button variant="ghost" size="sm" icon="logout" onClick={signOut} aria-label="Sign out" />
            </>
          ) : (
            <>
              <Button variant="ghost" size="sm" onClick={() => setAuth({ open: true, mode: 'login' })}>
                Log in
              </Button>
              <Button variant="primary" size="sm" onClick={() => setAuth({ open: true, mode: 'signup' })}>
                Sign up
              </Button>
            </>
          )}
        </div>
      </header>

      <div className="relative flex-1 min-h-0">
        <MapView
          network={network}
          lights={lights}
          start={start}
          end={end}
          routes={routes}
          selectedRoute={selectedRoute}
          playback={playback.position}
          selectedSignalId={selectedSignal}
          focus={focus}
          onMapClick={handleMapClick}
          onStartMove={(lat, lon) => {
            const s = { lat, lon }
            setStart(s)
            setPreset('')
            findRoute(s, end)
          }}
          onEndMove={(lat, lon) => {
            const e = { lat, lon }
            setEnd(e)
            setPreset('')
            findRoute(start, e)
          }}
          onSignalClick={selectSignal}
          rightInset={panelOpen && window.innerWidth >= 640 ? 400 : 0}
          bottomInset={panelOpen && window.innerWidth < 640 ? Math.round(window.innerHeight * 0.6) : 60}
        />

        <SignalSearch signals={network.graph.signals} onPick={selectSignal} />

        {hint && (
          <div className="pointer-events-none absolute top-20 sm:top-4 left-1/2 -translate-x-1/2 z-10 whitespace-nowrap rounded-full bg-dark-surface-container/90 backdrop-blur border border-dark-outline-variant px-4 py-2 font-label text-label-lg text-dark-on-surface shadow-lg flex items-center gap-2">
            <Icon name="ads_click" className="text-[18px] text-dark-primary" />
            {hint}
          </div>
        )}

        <div className="absolute bottom-6 left-16 z-10 hidden sm:flex items-center gap-3 rounded-full bg-dark-surface-container/90 backdrop-blur border border-dark-outline-variant/60 px-4 py-1.5 font-label text-[12px] text-dark-on-surface-variant">
          <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-[#3FB950]" />Green</span>
          <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-[#E3A008]" />Yellow</span>
          <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-[#E05252]" />Red</span>
          <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full border-[3px] border-dark-on-surface-variant" />Roundabout</span>
          <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-dark-tertiary" />Traffic</span>
          <span className="flex items-center gap-1.5"><span className="w-4 h-0.5 bg-dark-primary" />Route</span>
        </div>

        {/* Side panel on desktop, bottom sheet on phones (collapses to its tab bar). */}
        <aside
          className={`absolute z-10 flex flex-col bg-dark-surface-container-lowest/95 backdrop-blur border-dark-outline-variant/50 transition-transform duration-surface-enter ease-surface-enter inset-x-0 bottom-0 h-[60%] rounded-t-xl border-t sm:inset-x-auto sm:top-0 sm:right-0 sm:h-auto sm:w-[400px] sm:rounded-none sm:border-t-0 sm:border-l ${
            panelOpen ? 'translate-y-0 sm:translate-x-0' : 'translate-y-[calc(100%-3.75rem)] sm:translate-y-0 sm:translate-x-full'
          }`}
          aria-label="Optimizer controls"
        >
          <button
            type="button"
            onClick={() => setPanelOpen((o) => !o)}
            aria-label={panelOpen ? 'Hide control panel' : 'Show control panel'}
            aria-expanded={panelOpen}
            className="hidden sm:grid absolute top-4 -left-10 w-10 h-10 place-items-center rounded-l-md bg-dark-surface-container-lowest border border-r-0 border-dark-outline-variant/50 text-dark-on-surface hover:text-dark-primary"
          >
            <Icon name={panelOpen ? 'chevron_right' : 'chevron_left'} />
          </button>

          <nav className="flex items-center gap-1 p-2 border-b border-dark-outline-variant/50" role="tablist">
            <button
              type="button"
              onClick={() => setPanelOpen((o) => !o)}
              aria-label={panelOpen ? 'Collapse control panel' : 'Expand control panel'}
              aria-expanded={panelOpen}
              className="sm:hidden w-9 h-9 grid place-items-center rounded-full text-dark-on-surface-variant"
            >
              <Icon name={panelOpen ? 'expand_more' : 'expand_less'} />
            </button>
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => {
                  setTab(t.id)
                  setPanelOpen(true)
                }}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-full py-2 font-label text-label-lg transition-colors ${
                  tab === t.id ? 'bg-dark-surface-container-high text-dark-primary' : 'text-dark-on-surface-variant hover:text-dark-on-surface'
                }`}
              >
                <Icon name={t.icon} className="text-[18px]" />
                {t.label}
              </button>
            ))}
          </nav>

          <div className="flex-1 overflow-y-auto p-4">
            {tab === 'route' && (
              <RoutePanel
                start={start}
                end={end}
                preset={preset}
                onPreset={applyPreset}
                onFind={() => findRoute()}
                onSwap={swapTrip}
                onClear={clearTrip}
                routes={routes}
                baseline={baseline}
                snap={plan.snap}
                selectedRoute={selectedRoute}
                onSelectRoute={setSelectedRoute}
                routeError={routeError}
                departAt={departAt}
                onDeparture={changeDeparture}
                onOptimize={optimizeCorridor}
                onShare={shareTrip}
                notice={notice}
                playback={playback}
                signalName={(id) => network.graph.signalById.get(id)?.name}
              />
            )}
            {tab === 'signals' && (
              <SignalsPanel
                lights={lights}
                selectedId={selectedSignal}
                onSelect={selectSignal}
                onForce={(id, state) => {
                  network.setManualState(id, state)
                  afterSignalChange()
                }}
                onTiming={(id, t) => {
                  network.setTiming(id, t)
                  afterSignalChange()
                }}
                onAuto={(id) => {
                  network.resetSignal(id)
                  afterSignalChange()
                }}
                onBulk={bulk}
                busy={sync === 'saving'}
              />
            )}
            {tab === 'metrics' && (
              <MetricsPanel lights={lights} vehicles={vehicles} routes={routes} selectedRoute={selectedRoute} meta={NETWORK.meta} />
            )}

            {!user && (
              <p className="mt-4 rounded-md border border-dark-outline-variant/50 bg-dark-surface-container px-3 py-2.5 font-body text-[13px] text-dark-on-surface-variant">
                <button type="button" className="text-dark-primary underline underline-offset-2" onClick={() => setAuth({ open: true, mode: 'login' })}>
                  Log in
                </button>{' '}
                to save signal timings and overrides to your account.
              </p>
            )}
          </div>
        </aside>
      </div>

      <AuthDialog open={auth.open} initialMode={auth.mode} onClose={() => setAuth((a) => ({ ...a, open: false }))} onSignedIn={signIn} />
    </div>
  )
}
