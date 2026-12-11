import { ArrowLink, PulseDot } from './Shared.jsx'
import { LINKS } from '../links.js'

const IMG = {
  sensor:
    'https://lh3.googleusercontent.com/aida/ALJJyrAV1GooZqFvMJ8Awo778M-8XGWyAWYRaciBKWpEWJzxxsDdi6euh8G4F0YV4xmyiezce8c8BCFYFPmhbmx43nbaYXGlyN_88t2j1saplw3IxSivM3_sL_3z-8fPRd9zmYul3jPDLCc_3I3PgJgyhyHfE2kbS-846TQLi23RBT1YU12XHiXsefVmpxL0kiUAhZTg5EIDICW0h0tyAH3i8zW6FKK5oTLpxitlWYD1jPxcVl-8pND5ZUaJmIG1fLSkFUwB',
  avenue:
    'https://lh3.googleusercontent.com/aida/ALJJyrC9_jZxOwJqnbU8ttR6Tp0IF9kMCi80qycxc8Xwv17swP3h0gokS_7LE0LTWpR7Ulase_LUllCDO3YjtnQFCxNtAkGXdrwS6YOSlaeITokTJDYiU_77FESO0sdZflS8kgMU8Enz4nxGOPw_xe6mTKKlzyWVAKfy-1FBhR7XuIrFMbZIT2AkVunojrIlMcYJb6GsaItut2HyNfXWP5fSixp3JbbHTI88i8Ur7KcZU0ksel2_QAhu_lvJiklP2-VO1GG3',
  tram:
    'https://lh3.googleusercontent.com/aida/ALJJyrDRa2WP4arlWUWYwxf6qmcYZ9dsTEIxCM_sa0Soi2cs49M4uzYPIkqRAiYXIO-o8C32N0VExjbEwtsV5R2Jrfn9Gi2WS25iJs2CwL6JaYs9_KB-RfgFHfUSTUp2kSl8Kn4tHkfVE9mY6M0kmO4lcSImLwA3p-unORxVLPI391tBQq31PXKAQxqeHFxhOyxoI-7MxBe8N2GZsZ1mJR9sED-gXCvB5UkWIlwzkqfPtBBjER6zyfMb1MckVGDy8_yxU9_7BVI',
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
    alt: 'Optical traffic sensor mast at golden hour',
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
    alt: 'Tree-lined city avenue flowing smoothly at dusk',
    overlay: <WaveSyncBadge />,
