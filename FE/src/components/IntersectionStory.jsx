import { useEffect, useRef, useState } from 'react'
import { useScrollProgress } from '../hooks/useScrollProgress.js'
import fallbackPhoto from '../assets/dakshin-marg-queue.jpg'
import { LINKS } from '../links.js'
import { linkProps } from '../lib/router.js'
import { Icon } from './Shared.jsx'

const BEATS = [
  {
    kicker: '01 · A Chandigarh light point',
    title: 'Four approaches, one signal plan.',
    body: 'Tree-lined V-roads meet at a light point. East–west carries most of the traffic; north–south is quiet.',
  },
  {
    kicker: '02 · Fixed timers',
    title: 'The clock gives green to empty roads.',
    body: 'Each side gets the same green whether anyone is waiting or not, so the busy approach queues back through the junction.',
  },
  {
    kicker: '03 · Timing that reads demand',
    title: 'Green goes where the cars are.',
    body: 'Adaptive timing holds green while the queue clears and switches the moment the other side needs it. Same junction, same cars.',
  },
  {
    kicker: '04 · Your route',
    title: 'Ride the green, not the brakes.',
    body: 'Traffiq predicts each signal at the moment you arrive and plans the route that waits least, across all 424 Chandigarh intersections.',
  },
]

const fmtWait = (s) => `${s.toFixed(1)} s`

export default function IntersectionStory() {
  const sectionRef = useRef(null)
  const canvasRef = useRef(null)
  const sceneRef = useRef(null)
  const progressRef = useRef(0)
  const [beat, setBeat] = useState(0)
  const [stats, setStats] = useState(null)
  const [status, setStatus] = useState('idle') // idle | loading | ready | failed

  useScrollProgress(
    sectionRef,
    (p) => {
      progressRef.current = p
      sceneRef.current?.setProgress(p)
      const next = Math.min(BEATS.length - 1, Math.floor(p * BEATS.length))
      setBeat((b) => (b === next ? b : next))
    },
    'sticky',
  )

  // Load three.js and build the scene only when the section is about to scroll into view.
  useEffect(() => {
    const section = sectionRef.current
    let disposed = false
    let started = false
    const start = () => {
      if (started) return
      started = true
      setStatus('loading')
      import('../three/intersectionScene.js')
        .then(({ mountIntersection }) => {
          if (disposed) return
          const scene = mountIntersection(canvasRef.current, { onStats: setStats })
          scene.setProgress(progressRef.current)
          sceneRef.current = scene
          setStatus('ready')
        })
        .catch(() => !disposed && setStatus('failed'))
    }
    const io = new IntersectionObserver(([e]) => e.isIntersecting && start(), { rootMargin: '600px 0px' })
    io.observe(section)
    return () => {
      disposed = true
      io.disconnect()
      sceneRef.current?.dispose()
      sceneRef.current = null
    }
  }, [])

  return (
    <section ref={sectionRef} id="intersection" className="relative h-[420vh] bg-dark-background text-dark-on-background" aria-label="How adaptive signal timing works, in 3D">
      <div className="sticky top-0 h-screen w-full overflow-hidden">
        {status === 'failed' ? (
          <img src={fallbackPhoto} alt="" className="absolute inset-0 w-full h-full object-cover opacity-50" />
        ) : (
          <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" aria-hidden="true" />
        )}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-dark-background/90 via-dark-background/40 to-transparent md:via-dark-background/20" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-dark-background to-transparent" />

        {status !== 'ready' && status !== 'failed' && (
          <div className="absolute inset-0 grid place-items-center font-label text-label-sm uppercase text-dark-on-surface-variant">Building the junction…</div>
        )}

        <div className="relative z-10 h-full max-w-7xl mx-auto px-6 md:px-10 flex flex-col justify-center">
          <div className="relative max-w-md min-h-[22rem] md:min-h-[24rem]">
            {BEATS.map((b, i) => (
              <div
                key={b.kicker}
                aria-hidden={i !== beat}
                className={`absolute inset-x-0 top-0 flex flex-col gap-4 transition-all duration-700 ease-out ${
                  i === beat ? 'opacity-100 translate-y-0' : i < beat ? 'opacity-0 -translate-y-8' : 'opacity-0 translate-y-8'
                }`}
              >
                <p className="font-label text-label-sm uppercase text-dark-secondary tracking-widest">{b.kicker}</p>
                <h2 className="font-display text-display-md-mobile md:text-display-md text-dark-on-surface text-balance">{b.title}</h2>
                <p className="font-body text-body-lg text-dark-on-surface-variant text-pretty">{b.body}</p>
                {i === BEATS.length - 1 && (
                  <a
                    {...linkProps(LINKS.dashboard)}
                    className="pointer-events-auto self-start inline-flex items-center gap-2 rounded-full bg-dark-primary text-dark-on-primary px-5 py-2.5 font-label text-label-lg hover:opacity-90"
                  >
                    <Icon name="map" className="text-[18px]" />
                    Plan a Chandigarh trip
                  </a>
                )}
              </div>
            ))}
          </div>

          {stats && (
            <div className="flex flex-col gap-2 font-mono text-mono-md tabular-nums" role="status">
              <div className="flex flex-wrap gap-2">
                <span className={`rounded-full border px-3.5 py-1.5 ${stats.mode === 'fixed' ? 'border-dark-error/50 text-dark-error' : 'border-[#3FB950]/50 text-[#3FB950]'}`}>
                  {stats.mode === 'fixed' ? 'FIXED TIMERS' : 'ADAPTIVE TIMING'}
                </span>
                <span className="rounded-full border border-dark-outline-variant/60 bg-dark-surface/70 backdrop-blur px-3.5 py-1.5 text-dark-on-surface">
                  queued now {stats.queued}
                </span>
              </div>
              <span className="self-start rounded-full border border-dark-outline-variant/60 bg-dark-surface/70 backdrop-blur px-3.5 py-1.5 text-dark-on-surface-variant">
                avg wait per car: fixed <span className="text-dark-error">{fmtWait(stats.benchmark.fixed)}</span> · adaptive{' '}
                <span className="text-[#3FB950]">{fmtWait(stats.benchmark.adaptive)}</span>
              </span>
              <span className="font-label text-[11px] text-dark-on-surface-variant/70">20 simulated minutes of this junction, same arrivals for both</span>
            </div>
          )}
        </div>

        {/* Scroll progress rail */}
        <div className="absolute right-6 md:right-10 top-1/2 -translate-y-1/2 z-10 flex flex-col gap-3" aria-hidden="true">
          {BEATS.map((b, i) => (
            <span key={b.kicker} className={`block w-1.5 rounded-full transition-all duration-500 ${i === beat ? 'h-10 bg-dark-primary' : 'h-3 bg-dark-outline-variant'}`} />
          ))}
        </div>
      </div>
    </section>
  )
}
