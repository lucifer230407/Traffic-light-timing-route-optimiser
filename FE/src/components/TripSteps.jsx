import { useEffect, useRef } from 'react'
import { useScrollProgress } from '../hooks/useScrollProgress.js'
import { LINKS } from '../links.js'
import { linkProps } from '../lib/router.js'
import { Icon } from './Shared.jsx'

const STEPS = [
  {
    icon: 'ads_click',
    title: 'Pick two points',
    body: 'Click anywhere in Chandigarh or choose a landmark. Each point snaps onto the nearest main road.',
    stat: '2,367 junctions',
  },
  {
    icon: 'traffic',
    title: 'Know every light',
    body: 'All 424 intersections run a two-phase plan sized to their roads: longer cycles and more green where major roads meet.',
    stat: '424 signals',
  },
  {
    icon: 'schedule',
    title: 'Predict the arrival',
    body: 'Time-dependent Dijkstra works out which phase each light will be in at the second you reach it, rush hour included.',
    stat: '< 10 ms per route',
  },
  {
    icon: 'alt_route',
    title: 'Ride the greens',
    body: 'Three genuinely different routes, ranked by total time. Replay the drive and it arrives exactly when predicted.',
    stat: '0 s drift',
  },
]

// Where each step's signal sits along the drawn route (fraction of the track).
const SIGNAL_AT = [0.2, 0.43, 0.66, 0.89]

/**
 * Pinned section that scrolls sideways on desktop: a route line draws across the cards
 * and each step's signal turns green as the line reaches it. Stacks vertically on phones.
 */
export default function TripSteps() {
  const sectionRef = useRef(null)
  const trackRef = useRef(null)
  const signalRefs = useRef([])

  // Horizontal distance the track has to travel, in px, for the CSS transform.
  useEffect(() => {
    const section = sectionRef.current
    const track = trackRef.current
    const measure = () => section.style.setProperty('--shift', String(Math.max(track.scrollWidth - window.innerWidth, 0)))
    const ro = new ResizeObserver(measure)
    ro.observe(track)
    window.addEventListener('resize', measure)
    measure()
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [])

  useScrollProgress(
    sectionRef,
    (p) => {
      const desktop = window.innerWidth >= 768
      signalRefs.current.forEach((el, i) => {
        if (!el) return
        const on = desktop ? p >= SIGNAL_AT[i] - 0.04 : el.getBoundingClientRect().top < window.innerHeight * 0.7
        el.dataset.on = on ? 'true' : 'false'
      })
    },
    'sticky',
  )

  return (
    <section ref={sectionRef} id="trip" className="relative bg-dark-surface-container-lowest md:h-[340vh]" style={{ '--p': 0, '--shift': 0 }} aria-label="How a trip is planned">
      <div className="md:sticky md:top-0 md:h-screen md:overflow-hidden flex flex-col justify-center py-20 md:py-0">
        <div
          ref={trackRef}
          className="relative flex flex-col md:flex-row md:items-center gap-8 md:gap-10 px-6 md:pl-[8vw] md:pr-[10vw] w-full md:w-max will-change-transform md:[transform:translate3d(calc(var(--p)*var(--shift)*-1px),0,0)]"
        >
          {/* The route: draws itself as the section scrolls (desktop). */}
          <svg className="hidden md:block pointer-events-none absolute left-0 top-1/2 -translate-y-1/2 w-full h-48" viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
            <path d="M0 70 C 120 70, 160 30, 260 30 S 420 75, 520 60 S 700 20, 820 40 S 940 70, 1000 50" fill="none" stroke="currentColor" strokeWidth="2" className="text-dark-outline-variant/40" vectorEffect="non-scaling-stroke" />
            <path
              d="M0 70 C 120 70, 160 30, 260 30 S 420 75, 520 60 S 700 20, 820 40 S 940 70, 1000 50"
              fill="none"
              stroke="#FFB780"
              strokeWidth="2.2"
              strokeLinecap="round"
              pathLength="1"
              style={{ strokeDasharray: '1 1', strokeDashoffset: 'calc(1 - min(1, var(--p) * 1.04))', filter: 'drop-shadow(0 0 6px rgba(255,183,128,0.6))' }}
            />
          </svg>

          <div className="relative z-10 shrink-0 md:w-[30rem] flex flex-col gap-4" data-reveal="up">
            <p className="font-label text-label-sm uppercase text-dark-secondary">How a trip is planned</p>
            <h2 className="font-display text-display-md-mobile md:text-display-md text-dark-on-surface text-balance">
              From two clicks to <em className="italic font-normal text-dark-primary">every green.</em>
            </h2>
            <p className="font-body text-body-lg text-dark-on-surface-variant">Keep scrolling. The route draws itself.</p>
          </div>

          {STEPS.map((step, i) => (
            <article
              key={step.title}
              className="relative z-10 shrink-0 md:w-[24rem] rounded-xl border border-dark-outline-variant/50 bg-dark-surface-container/90 backdrop-blur p-6 md:p-7 flex flex-col gap-4 md:[transform:translate3d(0,calc((var(--p)-0.5)*var(--drift)*1px),0)]"
              style={{ '--drift': (i % 2 ? -1 : 1) * 60 }}
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-mono-md text-dark-on-surface-variant">0{i + 1}</span>
                <span
                  ref={(el) => (signalRefs.current[i] = el)}
                  data-on="false"
                  className="group/sig inline-flex items-center gap-2 rounded-full border border-dark-outline-variant/60 px-3 py-1 font-mono text-[11px] uppercase"
                  aria-hidden="true"
                >
                  <span className="w-2.5 h-2.5 rounded-full bg-[#E05252] transition-colors duration-500 group-data-[on=true]/sig:bg-[#3FB950] group-data-[on=true]/sig:shadow-[0_0_12px_#3FB950]" />
                  <span className="text-[#E05252] group-data-[on=true]/sig:text-[#3FB950] transition-colors duration-500">
                    <span className="group-data-[on=true]/sig:hidden">red</span>
                    <span className="hidden group-data-[on=true]/sig:inline">green</span>
                  </span>
                </span>
              </div>
              <Icon name={step.icon} className="text-[32px] text-dark-primary" />
              <h3 className="font-headline text-headline-lg-mobile text-dark-on-surface">{step.title}</h3>
              <p className="font-body text-body-md text-dark-on-surface-variant text-pretty">{step.body}</p>
              <p className="mt-auto pt-2 border-t border-dark-outline-variant/40 font-mono text-mono-md text-dark-on-surface tabular-nums">{step.stat}</p>
            </article>
          ))}

          <a
            {...linkProps(LINKS.dashboard)}
            className="relative z-10 shrink-0 self-start md:self-center inline-flex items-center gap-2 rounded-full bg-dark-primary text-dark-on-primary px-6 py-3 font-label text-label-lg hover:opacity-90"
          >
            <Icon name="map" className="text-[18px]" />
            Try it on the map
          </a>
        </div>

        {/* Progress bar along the bottom of the pinned stage. */}
        <div className="hidden md:block absolute left-[8vw] right-[8vw] bottom-10 h-px bg-dark-outline-variant/40" aria-hidden="true">
          <div className="h-full bg-dark-primary origin-left" style={{ transform: 'scaleX(var(--p))' }} />
        </div>
      </div>
    </section>
  )
}
