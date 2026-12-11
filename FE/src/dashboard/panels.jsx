import { useState } from 'react'
import { Icon } from '../components/Shared.jsx'
import { Button, Panel, Stat } from './ui.jsx'
import { PRESETS, STATE_DOT, STATE_TEXT, formatSeconds } from './constants.js'
import heroPhoto from '../assets/dakshin-marg-signal.jpg'


const ROUTE_NAMES = ['Optimal', 'Alternative B', 'Alternative C']

function LocationRow({ badge, badgeClass, title, point, placeholder }) {
  return (
    <div className="flex items-center gap-3 rounded-md bg-dark-surface-container-low border border-dark-outline-variant/40 px-3 py-2.5">
      <span className={`w-7 h-7 shrink-0 rounded-full grid place-items-center font-label font-bold text-[13px] ${badgeClass}`}>{badge}</span>
      <div className="min-w-0">
        <div className="font-label text-[11px] uppercase tracking-wider text-dark-on-surface-variant">{title}</div>
        <div className="font-body text-body-md text-dark-on-surface truncate">
          {point ? point.label || `${point.lat.toFixed(4)}, ${point.lon.toFixed(4)}` : <span className="text-dark-on-surface-variant/70">{placeholder}</span>}
        </div>
      </div>
    </div>
  )
}

// datetime-local wants local "YYYY-MM-DDTHH:mm".
function toLocalInput(epoch) {
  const d = new Date(epoch * 1000)
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

const QUICK_TIMES = [
  { label: '8:30 am', h: 8, m: 30 },
  { label: '1:00 pm', h: 13, m: 0 },
  { label: '6:30 pm', h: 18, m: 30 },
  { label: '11:00 pm', h: 23, m: 0 },
]

function nextAt(h, m) {
  const d = new Date()
  d.setHours(h, m, 0, 0)
  if (d.getTime() < Date.now()) d.setDate(d.getDate() + 1)
  return d.getTime() / 1000
}

function DeparturePicker({ departAt, onChange }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="font-label text-[11px] uppercase tracking-wider text-dark-on-surface-variant">Departure</span>
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => onChange(null)}
          aria-pressed={departAt == null}
          className={`rounded-full px-3 py-1 font-label text-[12px] border ${departAt == null ? 'bg-dark-primary text-dark-on-primary border-transparent' : 'border-dark-outline-variant text-dark-on-surface-variant hover:text-dark-on-surface'}`}
        >
          Leave now
        </button>
        {QUICK_TIMES.map((q) => (
          <button
            key={q.label}
            type="button"
            onClick={() => onChange(nextAt(q.h, q.m))}
            className="rounded-full px-3 py-1 font-label text-[12px] border border-dark-outline-variant text-dark-on-surface-variant hover:text-dark-on-surface"
          >
            {q.label}
          </button>
        ))}
      </div>
      <input
        type="datetime-local"
        aria-label="Departure date and time"
        value={departAt == null ? '' : toLocalInput(departAt)}
        onChange={(e) => onChange(e.target.value ? new Date(e.target.value).getTime() / 1000 : null)}
        className="rounded-md bg-dark-surface-container-low border border-dark-outline-variant text-dark-on-surface font-mono text-[13px] py-1.5 [color-scheme:dark] focus:border-dark-primary focus:ring-dark-primary"
      />
    </div>
  )
}

function BaselineCard({ baseline, optimal }) {
  if (!baseline) return null
  const saved = baseline.details.totalTime - optimal.details.totalTime
  if (baseline.sameAsOptimal || saved < 1) {
    return (
      <p className="rounded-md border border-dark-outline-variant/40 bg-dark-surface-container-low px-3 py-2 font-body text-[13px] text-dark-on-surface-variant">
        A navigator that ignores signal timings would pick the same route on this trip.
      </p>
    )
  }
  return (
    <div className="rounded-md border border-[#3FB950]/30 bg-[#3FB950]/10 px-3 py-2.5 flex flex-col gap-1">
      <div className="font-label text-[13px] text-[#9BE3A6] flex items-center gap-1.5">
        <Icon name="savings" className="text-[18px]" />
        Saves {formatSeconds(saved)} vs a signal-blind navigator
      </div>
      <div className="font-mono text-[12px] text-dark-on-surface-variant tabular-nums">
        Its pick: {formatSeconds(baseline.details.totalTime)} · {(baseline.details.distance / 1000).toFixed(2)} km · wait{' '}
        {formatSeconds(baseline.details.waitTime)} at {baseline.details.stops.filter((x) => x.wait > 0).length} reds
      </div>
    </div>
  )
}

// Photo: "Dakshin Marg - NH 5 - Hallomajra - Chandigarh 2016-08-05 6065" by Biswarup Ganguly,
// Wikimedia Commons, CC BY 3.0. The licence requires the visible credit below.
const PHOTO_PAGE = 'https://commons.wikimedia.org/wiki/File:Dakshin_Marg_-_NH_5_-_Hallomajra_-_Chandigarh_2016-08-05_6065.JPG'

function IntroBanner({ compact }) {
  return (
    <figure className="relative overflow-hidden rounded-lg border border-dark-outline-variant/50">
      <img
        src={heroPhoto}
        alt="Cars, scooters and a truck queued at a traffic signal on Dakshin Marg, Chandigarh"
        width={800}
        height={532}
        className={`w-full object-cover transition-[height] duration-surface-enter ${compact ? 'h-24' : 'h-44'}`}
        style={{ objectPosition: '50% 40%' }}
      />
      <div className="absolute inset-0 bg-gradient-to-t from-[#0F0E0D] via-[#0F0E0D]/60 to-transparent" aria-hidden="true" />
      <figcaption className="absolute inset-x-0 bottom-0 p-3 flex flex-col gap-0.5">
        {!compact && (
          <span className="font-title text-title-md text-dark-on-surface">Every red light costs you time.</span>
        )}
        <span className="font-body text-[12px] text-dark-on-surface-variant">
          {compact ? 'Dakshin Marg, Chandigarh' : 'Pick a start and destination: Traffiq finds the route that meets the most greens.'}
        </span>
        <span className="font-label text-[10px] text-dark-on-surface-variant/80">
          Photo:{' '}
          <a href={PHOTO_PAGE} target="_blank" rel="noreferrer noopener" className="underline underline-offset-2 hover:text-dark-primary">
            Biswarup Ganguly
          </a>
          , Wikimedia Commons,{' '}
          <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noreferrer noopener" className="underline underline-offset-2 hover:text-dark-primary">
            CC BY 3.0
          </a>
        </span>
      </figcaption>
    </figure>
  )
}

const clockText = (t) => (t == null ? '' : new Date(t * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }))

export function RoutePanel({
  start,
  end,
  preset,
  onPreset,
  onFind,
  onSwap,
  onClear,
  routes,
  baseline,
  snap,
  selectedRoute,
  onSelectRoute,
  routeError,
  departAt,
  onDeparture,
  onOptimize,
  onShare,
  notice,
  playback,
  signalName,
}) {
  const optimal = routes[0]
  const pb = playback
  const statusText = {
    idle: 'Find a route to enable vehicle playback.',
    ready: 'Ready. Start replays the selected route from its departure time, stopping at every red.',
    driving: `${clockText(pb.clock)} · driving, ${formatSeconds(pb.elapsed)} in`,
    waiting: `${clockText(pb.clock)} · red at ${signalName(pb.waitingAt) || 'signal'} (${formatSeconds(pb.waited)} waited so far)`,
    paused: `${clockText(pb.clock)} · paused, ${formatSeconds(pb.elapsed)} in`,
    arrived: `Arrived · ${formatSeconds(pb.elapsed)} trip, ${formatSeconds(pb.waited)} at signals (predicted ${formatSeconds(routes[selectedRoute]?.details.totalTime)})`,
  }[pb.status]

  return (
    <div className="flex flex-col gap-4">
      <IntroBanner compact={routes.length > 0} />
      <Panel title="Route selection" icon="pin_drop">
        <label className="flex flex-col gap-1.5">
          <span className="font-label text-[11px] uppercase tracking-wider text-dark-on-surface-variant">Quick presets</span>
          <select
            value={preset}
            onChange={(e) => onPreset(e.target.value)}
            className="rounded-md bg-dark-surface-container-low border border-dark-outline-variant text-dark-on-surface font-body text-body-md py-2 focus:border-dark-primary focus:ring-dark-primary"
          >
            <option value="" disabled>
              Choose a Chandigarh route…
            </option>
            {PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
        <LocationRow badge="S" badgeClass="bg-[#3FB950] text-[#0F0E0D]" title="Start" point={start} placeholder="Click the map or pick a preset" />
        <LocationRow badge="E" badgeClass="bg-dark-primary text-dark-on-primary" title="Destination" point={end} placeholder="Click the map again" />
        <DeparturePicker departAt={departAt} onChange={onDeparture} />
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" icon="route" onClick={onFind} disabled={!start || !end} className="flex-1">
            Find optimal route
          </Button>
          <Button icon="swap_vert" onClick={onSwap} disabled={!start || !end} aria-label="Swap start and destination" />
          <Button icon="restart_alt" onClick={onClear} aria-label="Clear selection" />
        </div>
        {routeError && <p className="text-[13px] text-dark-error">{routeError}</p>}
        {snap && Math.max(snap.start, snap.end) > 250 && (
          <p className="font-body text-[12px] text-dark-on-surface-variant">
            The map covers main roads only: {snap.start > 250 ? `start is ${Math.round(snap.start)} m` : ''}
            {snap.start > 250 && snap.end > 250 ? ' and ' : ''}
            {snap.end > 250 ? `destination is ${Math.round(snap.end)} m` : ''} from the nearest one (dashed line).
          </p>
        )}
      </Panel>

      {routes.length > 0 && (
        <Panel title="Routes · time-dependent Dijkstra" icon="alt_route">
          <ul className="flex flex-col gap-2">
            {routes.map((r, i) => {
              const delta = r.details.totalTime - optimal.details.totalTime
              const active = i === selectedRoute
              return (
                <li key={r.path.join(',')}>
                  <button
                    type="button"
                    onClick={() => onSelectRoute(i)}
                    aria-pressed={active}
                    className={`w-full text-left rounded-md border p-3 transition-colors ${
                      active
                        ? 'border-dark-primary bg-dark-primary/10'
                        : 'border-dark-outline-variant/50 bg-dark-surface-container-low hover:border-dark-outline'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-title text-title-md text-dark-on-surface flex items-center gap-2">
                        <span className={`w-2.5 h-2.5 rounded-full ${active ? 'bg-dark-primary' : 'bg-dark-outline'}`} />
                        {ROUTE_NAMES[i]}
                      </span>
                      <span className="font-mono text-mono-md tabular-nums text-dark-on-surface">
                        {formatSeconds(r.details.totalTime)}
                        {i > 0 &&
                          (delta >= 1 ? (
                            <span className="text-dark-error ml-1.5">+{formatSeconds(delta)}</span>
                          ) : (
                            <span className="text-dark-on-surface-variant ml-1.5">same ETA</span>
                          ))}
                      </span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[12px] text-dark-on-surface-variant tabular-nums">
                      <span>{(r.details.distance / 1000).toFixed(2)} km</span>
                      <span>{r.details.signals} signals</span>
                      <span>drive {formatSeconds(r.details.driveTime)}</span>
                      <span className={r.details.waitTime ? 'text-[#E3A008]' : ''}>wait {formatSeconds(r.details.waitTime)}</span>
                    </div>
                  </button>
                </li>
              )
            })}
          </ul>
          <BaselineCard baseline={baseline} optimal={optimal} />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" icon="auto_fix_high" onClick={onOptimize} className="flex-1">
              Optimize signals for this route
            </Button>
            <Button size="sm" icon="share" onClick={onShare}>
              Share
            </Button>
          </div>
          {notice && (
            <p role="status" className="font-body text-[12px] text-dark-primary break-all">
              {notice}
            </p>
          )}
          <p className="font-body text-[12px] text-dark-on-surface-variant">
            {departAt == null ? 'Leaving now' : `Leaving ${new Date(departAt * 1000).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' })}`}.
            Drive times include rush-hour slowdown, and each signal's wait uses its phase when you'd reach it. Alternatives come
            from re-routing with the optimal route's roads penalised. Optimizing retimes the signals along the selected route
            (a corridor green wave).
          </p>
        </Panel>
      )}

      <Panel title="Vehicle playback" icon="directions_car">
        <div className="flex flex-wrap items-center gap-2">
          {pb.running ? (
            <Button variant="primary" size="sm" icon="pause" onClick={pb.pause}>
              Pause
            </Button>
          ) : (
            <Button variant="primary" size="sm" icon="play_arrow" onClick={pb.play} disabled={pb.status === 'idle'}>
              {pb.status === 'paused' ? 'Resume' : pb.status === 'arrived' ? 'Replay' : 'Start vehicle'}
            </Button>
          )}
          <Button size="sm" icon="replay" onClick={pb.reset} disabled={pb.status === 'idle'}>
            Reset
          </Button>
          <label className="ml-auto flex items-center gap-2 font-label text-[12px] text-dark-on-surface-variant">
            Speed
            <select
              value={pb.speed}
              onChange={(e) => pb.setSpeed(Number(e.target.value))}
              className="rounded-full bg-dark-surface-container-low border border-dark-outline-variant text-dark-on-surface text-[13px] py-1 pl-3 pr-8 focus:border-dark-primary focus:ring-dark-primary"
            >
              {[1, 5, 10, 30].map((s) => (
                <option key={s} value={s}>
                  {s}×
                </option>
              ))}
            </select>
          </label>
        </div>
        <p
          role="status"
          className={`rounded-md px-3 py-2 font-body text-[13px] border ${
            pb.status === 'waiting'
              ? 'bg-dark-error-container/30 border-dark-error/30 text-dark-on-error-container'
              : pb.status === 'arrived'
                ? 'bg-[#3FB950]/10 border-[#3FB950]/30 text-[#9BE3A6]'
                : 'bg-dark-surface-container-low border-dark-outline-variant/40 text-dark-on-surface-variant'
          }`}
        >
          {statusText}
        </p>
      </Panel>
    </div>
  )
}

const FILTERS = ['all', 'green', 'yellow', 'red', 'manual', 'changed', 'roundabout', 'osm']
const FILTER_LABEL = { osm: 'OSM-mapped', changed: 'Retimed' }
const STATE_ABBR = { green: 'GRN', yellow: 'YEL', red: 'RED' }
const LIST_LIMIT = 150

function TimingField({ label, value, onChange, max }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="font-label text-[11px] uppercase tracking-wider text-dark-on-surface-variant">{label}</span>
      <input
        type="number"
        min={1}
        max={max}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-md bg-dark-surface-container-low border border-dark-outline-variant text-dark-on-surface font-mono text-mono-md py-1.5 focus:border-dark-primary focus:ring-dark-primary"
      />
    </label>
  )
}

function SignalControl({ light, onClose, onForce, onTiming, onAuto }) {
  const [timing, setTiming] = useState({ green: light.greenTime, yellow: light.yellowTime, red: light.redTime })
  const parsed = Object.fromEntries(Object.entries(timing).map(([k, v]) => [k, Number(v)]))
  const valid =
    Number.isInteger(parsed.green) && parsed.green >= 1 && parsed.green <= 180 &&
    Number.isInteger(parsed.yellow) && parsed.yellow >= 1 && parsed.yellow <= 30 &&
    Number.isInteger(parsed.red) && parsed.red > parsed.yellow && parsed.red <= 180

  const forceBtn = (state, label) => (
    <button
      type="button"
      onClick={() => onForce(state)}
      aria-pressed={light.isManual && light.state === state}
      className={`flex-1 rounded-full py-1.5 font-label text-[13px] border transition-colors ${
        light.isManual && light.state === state
          ? `${STATE_DOT[state]} text-[#0F0E0D] border-transparent`
          : 'border-dark-outline-variant text-dark-on-surface hover:bg-dark-surface-container-high'
      }`}
    >
      {label}
    </button>
  )

  return (
    <Panel
      title={`Override · ${light.name}`}
      icon="tune"
      className="border-dark-primary/60"
      action={
        <button type="button" onClick={onClose} aria-label="Close override panel" className="text-dark-on-surface-variant hover:text-dark-on-surface">
          <Icon name="close" className="text-[18px]" />
        </button>
      }
    >
      <div className="flex items-center gap-2 font-mono text-mono-md">
        <span className={`w-2.5 h-2.5 rounded-full ${STATE_DOT[light.state]}`} />
        <span className={STATE_TEXT[light.state]}>{light.state.toUpperCase()}</span>
        <span className="text-dark-on-surface-variant">{light.isManual ? '· held manually' : `· ${light.timeRemaining}s left`}</span>
      </div>
      <div>
        <div className="font-label text-[11px] uppercase tracking-wider text-dark-on-surface-variant mb-1.5">Force state</div>
        <div className="flex gap-2">
          {forceBtn('red', 'Red')}
          {forceBtn('yellow', 'Yellow')}
          {forceBtn('green', 'Green')}
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <TimingField label="Green s" value={timing.green} max={180} onChange={(v) => setTiming((t) => ({ ...t, green: v }))} />
        <TimingField label="Yellow s" value={timing.yellow} max={30} onChange={(v) => setTiming((t) => ({ ...t, yellow: v }))} />
        <TimingField label="Red s" value={timing.red} max={180} onChange={(v) => setTiming((t) => ({ ...t, red: v }))} />
      </div>
      <div className="flex gap-2">
        <Button variant="primary" size="sm" icon="save" disabled={!valid} onClick={() => onTiming(parsed)} className="flex-1">
          Apply timing
        </Button>
        <Button size="sm" icon="autorenew" onClick={onAuto} className="flex-1">
          Back to auto
        </Button>
      </div>
      {!valid && <p className="text-[12px] text-dark-error">Green: 1–180 s. Yellow: 1–30 s. Red: longer than yellow, up to 180 s. Whole seconds only.</p>}
      <p className="font-body text-[12px] text-dark-on-surface-variant">
        Two-phase signal: times are for the main road. Its red is the cross road's green plus yellow. Cross road is{' '}
        <span className={STATE_TEXT[light.crossState]}>{light.crossState}</span> now.
      </p>
    </Panel>
  )
}

export function SignalsPanel({ lights, selectedId, onSelect, onForce, onTiming, onAuto, onBulk, busy }) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const selected = lights.find((l) => l.id === selectedId)
  const q = query.trim().toLowerCase()
  const visible = lights.filter((l) => {
    if (q && !l.name.toLowerCase().includes(q) && !l.id.includes(q)) return false
    if (filter === 'manual') return l.isManual
    if (filter === 'changed') return l.changed
    if (filter === 'roundabout') return l.kind === 'roundabout'
    if (filter === 'osm') return l.osm
    return filter === 'all' || l.state === filter
  })

  return (
    <div className="flex flex-col gap-4">
      {selected && (
        <SignalControl
          key={selected.id}
          light={selected}
          onClose={() => onSelect(null)}
          onForce={(s) => onForce(selected.id, s)}
          onTiming={(t) => onTiming(selected.id, t)}
          onAuto={() => onAuto(selected.id)}
        />
      )}

      <Panel title="Signal plan" icon="settings_suggest">
        <div className="grid grid-cols-2 gap-2">
          <Button size="sm" icon="waves" onClick={() => onBulk('greenWave')} disabled={busy}>
            Green wave
          </Button>
          <Button size="sm" icon="shuffle" onClick={() => onBulk('randomize')} disabled={busy}>
            Randomize
          </Button>
          <Button size="sm" variant="danger" icon="history" onClick={() => onBulk('resetAll')} disabled={busy} className="col-span-2">
            Reset all to defaults
          </Button>
        </div>
        <p className="font-body text-[12px] text-dark-on-surface-variant">
          Each intersection runs a two-phase plan sized to its roads: 120 s cycles where major roads meet, 90 s elsewhere,
          with the larger road getting more green. Green wave times every signal so traffic heading out from Sector 17 keeps
          meeting greens.
        </p>
      </Panel>

      <Panel title={`Live signals · ${visible.length}/${lights.length}`} icon="traffic">
        <div className="relative">
          <Icon name="search" className="pointer-events-none absolute z-10 left-3 top-1/2 -translate-y-1/2 text-[18px] text-dark-on-surface-variant" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search road, sector or junction…"
            className="w-full rounded-full bg-dark-surface-container-low border border-dark-outline-variant text-dark-on-surface placeholder:text-dark-on-surface-variant/60 pl-9 pr-3 py-2 font-body text-[14px] focus:border-dark-primary focus:ring-dark-primary"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              aria-pressed={filter === f}
              className={`rounded-full px-3 py-1 font-label text-[12px] capitalize border transition-colors ${
                filter === f ? 'bg-dark-primary text-dark-on-primary border-transparent' : 'border-dark-outline-variant text-dark-on-surface-variant hover:text-dark-on-surface'
              }`}
            >
              {FILTER_LABEL[f] || f}
            </button>
          ))}
        </div>
        <ul className="flex flex-col gap-1.5 max-h-[46vh] overflow-y-auto pr-1 -mr-1">
          {visible.length === 0 && <li className="text-[13px] text-dark-on-surface-variant py-2">No signals match this filter.</li>}
          {visible.slice(0, LIST_LIMIT).map((l) => (
            <li key={l.id}>
              <button
                type="button"
                onClick={() => onSelect(l.id)}
                className={`w-full flex items-center gap-3 rounded-md px-3 py-2 border text-left transition-colors ${
                  l.id === selectedId ? 'border-dark-primary bg-dark-primary/10' : 'border-transparent hover:bg-dark-surface-container-high'
                }`}
              >
                <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${STATE_DOT[l.state]}`} />
                <span className="flex-1 min-w-0 font-body text-[14px] text-dark-on-surface truncate" title={l.name}>
                  {l.name}
                  {l.isManual && (
                    <span className="ml-2 rounded-full bg-dark-primary/15 text-dark-primary px-1.5 py-0.5 font-label text-[10px] uppercase tracking-wider">
                      manual
                    </span>
                  )}
                </span>
                <span className={`font-mono text-[12px] tabular-nums ${STATE_TEXT[l.state]}`}>
                  {STATE_ABBR[l.state]} {l.isManual ? 'HOLD' : `${l.timeRemaining}s`}
                </span>
              </button>
            </li>
          ))}
          {visible.length > LIST_LIMIT && (
            <li className="text-[12px] text-dark-on-surface-variant py-2">
              Showing {LIST_LIMIT} of {visible.length}. Search to narrow the list, or click a signal on the map.
            </li>
          )}
        </ul>
      </Panel>
    </div>
  )
}

export function MetricsPanel({ lights, vehicles, routes, selectedRoute, meta }) {
  const count = (s) => lights.filter((l) => l.state === s).length
  const manual = lights.filter((l) => l.isManual).length
  const waiting = vehicles.filter((v) => v.waiting).length
  const flow = lights.length ? Math.round((count('green') / lights.length) * 100) : 0
  const route = routes[selectedRoute]
  const d = route?.details
  const drivePct = d && d.totalTime ? Math.round((d.driveTime / d.totalTime) * 100) : null

  return (
    <div className="flex flex-col gap-4">
      <Panel title="Network now" icon="monitoring">
        <div className="grid grid-cols-2 gap-2">
          <Stat label="Intersections" value={lights.length} />
          <Stat label="Green right now" value={`${flow}%`} tone="text-[#3FB950]" />
          <Stat label="Red / yellow" value={`${count('red')} / ${count('yellow')}`} tone="text-[#E05252]" />
          <Stat label="Manual overrides" value={manual} tone={manual ? 'text-dark-primary' : 'text-dark-on-surface'} />
          <Stat label="Vehicles tracked" value={vehicles.length} tone="text-dark-tertiary" />
          <Stat label="Queued at reds" value={waiting} />
        </div>
      </Panel>

      <Panel title="Chandigarh road network" icon="hub">
        <div className="grid grid-cols-2 gap-2">
          <Stat label="Road junctions" value={meta.counts.nodes.toLocaleString()} />
          <Stat label="Road segments" value={meta.counts.edges.toLocaleString()} />
          <Stat label="Roundabouts" value={meta.counts.roundabouts} />
          <Stat label="Signals mapped in OSM" value={meta.counts.osmMappedSignals} />
        </div>
        <p className="font-body text-[12px] text-dark-on-surface-variant">
          Major roads (V2/V3 sector roads and above) from OpenStreetMap
          {meta.osmTimestamp ? `, data as of ${meta.osmTimestamp.slice(0, 10)}` : ''}. Every intersection where three or more
          roads meet has a signal; {meta.counts.osmMappedSignals} of them match signals already mapped in OSM.
        </p>
      </Panel>

      <Panel title="Route delay breakdown" icon="donut_large">
        {d ? (
          <>
            <div className="flex justify-between font-label text-[12px] text-dark-on-surface-variant">
              <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-dark-primary" />Drive {formatSeconds(d.driveTime)}</span>
              <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-[#E05252]" />Signal wait {formatSeconds(d.waitTime)}</span>
            </div>
            <div className="h-3 w-full rounded-full overflow-hidden bg-dark-surface-container-low flex">
              <div className="h-full bg-dark-primary transition-all duration-surface-enter" style={{ width: `${drivePct}%` }} />
              <div className="h-full bg-[#E05252] transition-all duration-surface-enter" style={{ width: `${100 - drivePct}%` }} />
            </div>
            <p className="font-mono text-[12px] text-dark-on-surface-variant tabular-nums">
              {drivePct}% moving · {100 - drivePct}% stopped at signals · {d.stops.filter((s) => s.wait > 0).length} of {d.signals} signals cause a wait
            </p>
          </>
        ) : (
          <p className="font-body text-[13px] text-dark-on-surface-variant">Find a route to see how much of the trip is spent at signals.</p>
        )}
      </Panel>
    </div>
  )
}
