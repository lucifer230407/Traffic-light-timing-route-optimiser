import { useRef } from 'react'
import { ArrowLink, PulseDot } from './Shared.jsx'
import { useScrollProgress } from '../hooks/useScrollProgress.js'
import { LINKS } from '../links.js'

import signalArrows from '../assets/signal-arrows-night.jpg'
import roadLightTrails from '../assets/chandigarh-road-light-trails.jpg'
import ctuBus from '../assets/ctu-bus-roundabout.jpg'

// Photos from Wikimedia Commons; each is credited under its card as its licence requires.
const IMG = {
  sensor: {
    src: signalArrows,
    credit: 'Abhishek Singh',
    license: 'CC BY-SA 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/2.0/',
    page: 'https://commons.wikimedia.org/wiki/File:Mumbai_traffic_light_-_Flickr_-_askmeaks.jpg',
  },
  avenue: {
    src: roadLightTrails,
    credit: 'Pm.madhav',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
    page: 'https://commons.wikimedia.org/wiki/File:Chandigarhroad.JPG',
  },
  tram: {
    src: ctuBus,
    credit: 'Blessonprakash92',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    page: 'https://commons.wikimedia.org/wiki/File:CTUbus2.jpg',
  },
}

const BADGE =
  'pointer-events-none absolute bottom-4 inline-flex items-center gap-2 rounded-full bg-dark-background/75 backdrop-blur-md border border-dark-outline-variant/50 px-3 py-1.5'

function StatusBadge({ text }) {
  return (
    <div aria-hidden="true" className={`${BADGE} left-4`}>
      <PulseDot ariaHidden={false} />
      <span className="font-mono text-[11px] text-dark-on-surface tabular-nums">{text}</span>
    </div>
  )
}

function WaveSyncBadge() {
  const delays = [0, 320, 640, 960]
  return (
    <div aria-hidden="true" className={`${BADGE} right-4 gap-3 px-3.5`}>
      <span className="font-mono text-[11px] text-dark-on-surface-variant">WAVE SYNC</span>
      <span className="inline-flex items-center gap-1.5">
        {delays.map((d, i) => (
          <span key={d} className="contents">
            {i > 0 && <span className="w-3 h-px bg-dark-outline-variant"></span>}
            <span className="wave-node w-2 h-2 rounded-full bg-accent" style={{ '--node-delay': `${d}ms` }}></span>
          </span>
        ))}
      </span>
    </div>
  )
}

const ROWS = [
  {
    eyebrow: '01 · Vision',
    title: 'Optical Queue Sensing',
    body: 'Estimates vehicle density, turning queues, and waiting pedestrians from standard mast cameras—no road trenching or inductive loop maintenance required.',
    img: IMG.sensor,
    alt: 'Signal heads glowing with left, straight and right arrows at night',
    overlay: (
      <>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-transparent via-accent/20 to-transparent animate-scan-sweep"
        ></div>
        <StatusBadge text="OPTICAL LOCK · 18 VEHICLES" />
      </>
    ),
  },
  {
    eyebrow: '02 · Coordination',
    title: 'Green-Wave Sync',
    body: 'Neighboring intersections share upstream arrival forecasts so platoons glide through consecutive greens instead of stopping block by block.',
    img: IMG.avenue,
    alt: 'Car light trails along a tree-lined Chandigarh road at dusk',
    overlay: <WaveSyncBadge />,
    reversed: true,
  },
  {
    eyebrow: '03 · Priority',
    title: 'Transit & Emergency',
    body: 'Recognizes approaching CTU buses, ambulances, and fire engines to clear paths safely while keeping cross-street delays minimal.',
    img: IMG.tram,
    alt: 'Green CTU electric bus going round a roundabout in Chandigarh',
    overlay: <StatusBadge text="CTU BUS · PRIORITY GRANTED" />,
  },
]

function CapabilityRow({ row }) {
  const { reversed } = row
  const ref = useRef(null)
  useScrollProgress(ref, null, 'through', { decorative: true })
  return (
    <article ref={ref} style={{ '--p': 0.5 }} className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
      <div
        className={`tilt-card group lg:col-span-7 rounded-lg overflow-hidden border border-dark-outline-variant/40 aspect-[16/10] bg-dark-surface-container relative ${
          reversed ? 'order-1 lg:order-2' : ''
        }`}
        data-reveal={reversed ? 'wipe-right' : 'wipe-left'}
        style={{ '--reveal-delay': '0ms' }}
      >
        <div className="tilt-glare" aria-hidden="true"></div>
        {/* Photo drifts inside its frame as the card scrolls past. */}
        <div className="absolute inset-0 will-change-transform" style={{ transform: 'translate3d(0, calc((0.5 - var(--p)) * 16%), 0) scale(1.18)' }}>
          <img
            src={row.img.src}
            alt={row.alt}
            loading="lazy"
            className="w-full h-full object-cover transition-transform duration-surface-enter group-hover:scale-105"
          />
        </div>
        {row.overlay}
        <a
          href={row.img.page}
          target="_blank"
          rel="noreferrer noopener"
          className="absolute top-3 right-3 z-10 rounded-full bg-dark-background/70 backdrop-blur px-2.5 py-1 font-label text-[10px] text-dark-on-surface-variant hover:text-dark-primary"
        >
          Photo: {row.img.credit}, {row.img.license}
        </a>
      </div>
      <div
        className={`lg:col-span-5 flex flex-col gap-4 ${reversed ? 'lg:pr-6 order-2 lg:order-1' : 'lg:pl-6'}`}
        data-reveal={reversed ? 'left' : 'right'}
        style={{ '--reveal-delay': '120ms' }}
      >
        <p className="font-label text-label-sm uppercase text-dark-secondary">{row.eyebrow}</p>
        <h3 className="font-headline text-headline-lg-mobile md:text-headline-lg text-dark-on-surface">{row.title}</h3>
        <p className="font-body text-body-lg text-dark-on-surface-variant text-pretty">{row.body}</p>
      </div>
    </article>
  )
}

export default function CapabilitiesSection() {
  return (
    <section id="corridors" className="w-full bg-dark-surface-container-low py-20 md:py-28 px-6 md:px-10">
      <div className="max-w-7xl mx-auto flex flex-col gap-16">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6" data-reveal="up">
          <div className="flex flex-col gap-3 max-w-xl">
            <p className="font-label text-label-sm uppercase text-dark-secondary">How It Flows</p>
            <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-dark-on-surface text-balance">
              Three layers of quiet intersection intelligence
            </h2>
          </div>
          <ArrowLink href={LINKS.intersectionDetail}>Inspect Elm &amp; 4th Ave</ArrowLink>
        </div>

        {ROWS.map((row) => (
          <CapabilityRow key={row.title} row={row} />
        ))}
      </div>
    </section>
  )
}
