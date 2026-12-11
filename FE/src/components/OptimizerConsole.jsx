import { useEffect, useRef, useState } from 'react'
import { ArrowLink, PulseDot } from './Shared.jsx'
import { useScrollProgress } from '../hooks/useScrollProgress.js'
import { LINKS } from '../links.js'

const WARM = '#FFB780'
const RED = '#E05252'

// Everything the console shows for each controller mode.
const MODES = {
  adaptive: {
    delay: 14.2,
    phaseSeconds: 28,
    phaseLabel: 'N/S GREEN',
    efficiency: 'FLOW EFFICIENCY 94%',
    efficiencyColor: 'text-dark-primary',
    efficiencyDot: 'bg-accent',
    ns: { queue: 4, go: true },
    ew: { queue: 2, go: false },
    topology: 'N/S PLATOON CLEARING · E/W BUFFERED',
  },
  fixed: {
    delay: 39.8,
    phaseSeconds: 60,
    phaseLabel: 'FIXED CYCLE',
    efficiency: 'FLOW EFFICIENCY 61%',
    efficiencyColor: 'text-dark-secondary',
    efficiencyDot: 'bg-signal-amber',
    ns: { queue: 19, go: false },
    ew: { queue: 0, go: true },
    topology: 'N/S QUEUE BACKUP · EMPTY E/W GREEN',
  },
}

const BTN_ACTIVE =
  'inline-flex items-center gap-2 rounded-full bg-dark-primary text-dark-on-primary px-5 py-2.5 font-label text-label-lg transition-opacity duration-state-change hover:opacity-90'
const BTN_IDLE =
  'inline-flex items-center gap-2 rounded-full border border-dark-outline-variant bg-dark-surface-container-low text-dark-on-surface px-5 py-2.5 font-label text-label-lg hover:bg-dark-surface-container-high transition-colors duration-state-change'

// Eases the displayed number toward `target` over 450ms.
function useTweenedNumber(target) {
  const [value, setValue] = useState(target)
  const valueRef = useRef(target)

  useEffect(() => {
    const start = valueRef.current
    let startTs = null
    let rafId
    function step(ts) {
      if (startTs === null) startTs = ts
      const p = Math.min((ts - startTs) / 450, 1)
      const eased = 1 - Math.pow(1 - p, 3)
      const v = p < 1 ? start + (target - start) * eased : target
      valueRef.current = v
      setValue(v)
      if (p < 1) rafId = requestAnimationFrame(step)
    }
    rafId = requestAnimationFrame(step)
    return () => cancelAnimationFrame(rafId)
  }, [target])

  return value
}

function ApproachCard({ title, queue, go }) {
  return (
    <div className="rounded-md bg-dark-surface-container p-5 border border-dark-outline-variant/40 flex items-center justify-between gap-3 transition-colors duration-state-change hover:border-dark-primary/40">
      <div className="flex flex-col gap-1 min-w-0">
        <span className="font-title text-title-md text-dark-on-surface">{title}</span>
        <span className="font-mono text-mono-md tabular-nums text-dark-on-surface-variant">Queue: {queue} vehicles</span>
      </div>
      <div className="flex items-center gap-2 rounded-full bg-dark-background px-3 py-1.5 shrink-0">
        <span className={`w-3 h-3 rounded-full ${go ? 'bg-accent' : 'bg-signal-red'}`} aria-hidden="true"></span>
        <span className="font-mono text-mono-md text-dark-on-surface">{go ? 'GO' : 'HOLD'}</span>
      </div>
    </div>
  )
}

function FlowLane({ d, go, width }) {
  return (
    <path
      d={d}
      stroke={go ? WARM : RED}
      strokeWidth={width}
      strokeLinecap="round"
      className={go ? 'flow-lane-active' : 'flow-lane-slow'}
    />
  )
}

export default function OptimizerConsole() {
  const [mode, setMode] = useState('adaptive')
  const [phaseSeconds, setPhaseSeconds] = useState(MODES.adaptive.phaseSeconds)
  const config = MODES[mode]
  const delay = useTweenedNumber(config.delay)

  // Countdown that resets to the current mode's cycle length.
  useEffect(() => {
    const id = setInterval(() => {
      setPhaseSeconds((s) => (s > 1 ? s - 1 : MODES[mode].phaseSeconds))
    }, 1000)
    return () => clearInterval(id)
  }, [mode])

  const sectionRef = useRef(null)
  useScrollProgress(sectionRef, null, 'enter', { decorative: true })

  function selectMode(next) {
    setMode(next)
    setPhaseSeconds(MODES[next].phaseSeconds)
  }

  return (
    <section ref={sectionRef} id="optimizer" style={{ '--p': 0 }} className="w-full bg-dark-background py-20 md:py-28 px-6 md:px-10">
      <div
        style={{
          transform: 'perspective(1400px) translate3d(0, calc((1 - var(--p)) * 60px), 0) rotateX(calc((1 - var(--p)) * 10deg)) scale(calc(0.9 + 0.1 * var(--p)))',
          opacity: 'calc(0.25 + 0.75 * var(--p))',
          transformOrigin: '50% 0%',
        }}
        className="will-change-transform max-w-7xl mx-auto rounded-xl bg-dark-surface-container border border-dark-outline-variant/50 p-8 md:p-12 flex flex-col gap-10"
      >
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-8 border-b border-dark-outline-variant/40">
          <div className="flex flex-col gap-3 max-w-2xl">
            <span
              role="status"
              className="self-start inline-flex items-center gap-2 rounded-full bg-dark-surface-container-high px-3.5 py-1.5 border border-dark-outline-variant/50 text-dark-on-surface"
            >
              <PulseDot />
              <span className="font-label text-label-sm uppercase">Interactive Optimizer</span>
            </span>
            <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-dark-on-surface text-balance">
              Compare fixed timers against Traffiq
            </h2>
            <p className="font-body text-body-md text-dark-on-surface-variant text-pretty">
              Switch controller modes to inspect how Traffiq redistributes green time when North–South evening traffic
              surges.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              aria-pressed={mode === 'adaptive'}
              onClick={() => selectMode('adaptive')}
              className={mode === 'adaptive' ? BTN_ACTIVE : BTN_IDLE}
            >
              Traffiq Adaptive
            </button>
            <button
              type="button"
              aria-pressed={mode === 'fixed'}
              onClick={() => selectMode('fixed')}
              className={mode === 'fixed' ? BTN_ACTIVE : BTN_IDLE}
            >
              Fixed 60s Timer
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-4 rounded-lg bg-dark-surface-container-low border border-dark-outline-variant/40 p-6 flex flex-col justify-between gap-6">
            <div className="flex flex-col gap-1">
              <span className="font-label text-label-sm uppercase text-dark-on-surface-variant">Avg Queue Delay</span>
              <span className="font-display text-display-md-mobile md:text-display-md tabular-nums text-dark-primary">
                {delay.toFixed(1)}s
              </span>
            </div>
            <div className="flex flex-col gap-1 pt-4 border-t border-dark-outline-variant/40">
              <span className="font-label text-label-sm uppercase text-dark-on-surface-variant">Active Phase</span>
              <span className="font-mono text-title-lg tabular-nums text-dark-secondary">
                {config.phaseLabel} · {phaseSeconds}s
              </span>
            </div>
          </div>

          <div className="lg:col-span-8 rounded-lg bg-dark-surface-container-low border border-dark-outline-variant/40 p-6 flex flex-col justify-between gap-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="font-label text-label-sm uppercase text-dark-on-surface-variant">
                Intersection · Elm &amp; 4th Ave
              </span>
              <span className="inline-flex items-center gap-2">
                <PulseDot dotClassName={config.efficiencyDot} />
                <span className={`font-mono text-mono-md tabular-nums ${config.efficiencyColor}`}>
                  {config.efficiency}
                </span>
              </span>
            </div>

            {/* Live intersection flow topology */}
            <div
              className="relative rounded-md bg-dark-background/80 border border-dark-outline-variant/40 px-4 py-3 overflow-hidden"
              aria-hidden="true"
            >
              <svg viewBox="0 0 640 96" className="w-full h-24 block" fill="none" xmlns="http://www.w3.org/2000/svg">
                <rect x="0" y="34" width="640" height="28" rx="2" fill="#1C1A18" />
                <rect x="296" y="0" width="48" height="96" rx="2" fill="#1C1A18" />
                <rect x="296" y="34" width="48" height="28" fill="#25221F" stroke="#3D3833" strokeWidth="1" />
                <FlowLane d="M312 0 L312 96" go={config.ns.go} width={2.5} />
                <FlowLane d="M328 96 L328 0" go={config.ns.go} width={2.5} />
                <FlowLane d="M0 43 L292 43" go={config.ew.go} width={2} />
                <FlowLane d="M640 53 L348 53" go={config.ew.go} width={2} />
                <circle cx="320" cy="48" r="5" fill={WARM} />
                <circle cx="320" cy="48" r="10" stroke={WARM} strokeOpacity="0.35" strokeWidth="1.5" />
              </svg>
              <div className="flex items-center justify-between text-[11px] font-mono text-dark-on-surface-variant/80 mt-1">
                <span>LIVE PHASE TOPOLOGY</span>
                <span>{config.topology}</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <ApproachCard title="North / South" queue={config.ns.queue} go={config.ns.go} />
              <ApproachCard title="East / West" queue={config.ew.queue} go={config.ew.go} />
            </div>

            <div className="flex justify-end">
              <ArrowLink href={LINKS.intersectionDetail}>Open Full Intersection Detail</ArrowLink>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
