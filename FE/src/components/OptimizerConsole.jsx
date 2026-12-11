import { useEffect, useRef, useState } from 'react'
import { ArrowLink, PulseDot } from './Shared.jsx'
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

  function selectMode(next) {
    setMode(next)
    setPhaseSeconds(MODES[next].phaseSeconds)
  }

  return (
