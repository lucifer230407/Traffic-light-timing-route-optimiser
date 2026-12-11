import { useRef } from 'react'
import { useScrollProgress } from '../hooks/useScrollProgress.js'

const METRICS = [
  {
    label: 'Delay Reduction',
    description: 'Average intersection wait time across pilot corridors',
    value: '-38%',
    color: 'text-dark-primary',
  },
  {
    label: 'Control Loop',
    description: 'Continuous phase demand re-evaluation cadence',
    value: '200ms',
    color: 'text-dark-secondary',
  },
  {
    label: 'Corridor Capacity',
    description: 'Peak-hour vehicle throughput improvement',
    value: '+27%',
    color: 'text-dark-primary',
  },
]

const LEAD = 'Most traffic lights run on clocks set years ago.'.split(' ')
const PUNCH = 'Traffiq listens to the street.'.split(' ')
const WORDS = LEAD.length + PUNCH.length

// Each word brightens in turn as the heading scrolls up the screen.
function Word({ children, i, className = '' }) {
  return (
    <span
      className={`inline-block transition-none ${className}`}
      style={{ opacity: `calc(0.14 + 0.86 * clamp(0, (var(--p) - 0.1) / 0.32 * ${WORDS} - ${i}, 1))` }}
    >
      {children}&nbsp;
    </span>
  )
}

export default function IdeaSection() {
  const sectionRef = useRef(null)
  useScrollProgress(sectionRef, null, 'through', { decorative: true })
  return (
    <section ref={sectionRef} id="how-it-works" style={{ '--p': 0 }} className="w-full bg-dark-background text-dark-on-background py-20 md:py-28 px-6 md:px-10">
      <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
        <div className="lg:col-span-6 flex flex-col gap-5" data-reveal="up">
          <p className="font-label text-label-sm uppercase text-dark-secondary">The Idea</p>
          <h2 className="font-display text-display-md-mobile md:text-display-md text-dark-on-surface text-balance">
            <span className="sr-only">Most traffic lights run on clocks set years ago. Traffiq listens to the street.</span>
            <span aria-hidden="true">
              {LEAD.map((w, i) => (
                <Word key={i} i={i}>
                  {w}
                </Word>
              ))}
              {PUNCH.map((w, i) => (
                <Word key={`p${i}`} i={LEAD.length + i} className="italic font-normal text-dark-primary">
                  {w}
                </Word>
              ))}
            </span>
          </h2>
          <p className="font-body text-body-lg text-dark-on-surface-variant max-w-prose text-pretty">
            Traditional intersections waste millions of hours idling at empty red lights. Traffiq pairs existing
            street cameras with a lightweight reinforcement-learning controller that reads real-time queue length,
            pedestrian crossings, and approaching transit—adjusting green windows dynamically without hardware
            overhauls.
          </p>
        </div>

        <div className="lg:col-span-6 flex flex-col gap-4">
          {METRICS.map((m, i) => (
            <div
              key={m.label}
              className="tilt-card rounded-lg bg-dark-surface-container border border-dark-outline-variant/50 p-6 flex items-center justify-between gap-6 hover:border-dark-primary/40"
              data-reveal="right"
              style={{ '--reveal-delay': `${i * 120}ms` }}
            >
              <div className="tilt-glare" aria-hidden="true"></div>
              <div className="flex flex-col gap-1 relative z-10">
                <span className="font-label text-label-sm uppercase text-dark-on-surface-variant">{m.label}</span>
                <span className="font-body text-body-md text-dark-on-surface">{m.description}</span>
              </div>
              <span
                className={`relative z-10 font-display text-display-md-mobile md:text-display-md tabular-nums shrink-0 ${m.color}`}
                data-count-target={m.value}
              >
                {m.value}
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
