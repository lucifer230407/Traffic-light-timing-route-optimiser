import { useRef } from 'react'
import { useScrollProgress } from '../hooks/useScrollProgress.js'
import { LINKS } from '../links.js'
import { linkProps } from '../lib/router.js'

const FOOTER_LINKS = [
  { href: '#how-it-works', label: 'The Idea' },
  { href: '#corridors', label: 'Capabilities' },
  { href: LINKS.dashboard, label: 'Live Optimizer' },
  { href: LINKS.operatorSettings, label: 'Signal Control' },
]

export default function Footer() {
  const ref = useRef(null)
  useScrollProgress(ref, null, 'enter', { decorative: true })
  return (
    <footer ref={ref} style={{ '--p': 0 }} className="w-full overflow-hidden bg-dark-surface-container-lowest text-dark-on-surface border-t border-dark-outline-variant/50 pt-14 px-6 md:px-10">
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <span className="font-display italic text-headline-md text-dark-on-surface">Traffiq</span>
            <span className="w-2 h-2 rounded-full bg-accent" aria-hidden="true"></span>
          </div>
          <p className="font-body text-body-md text-dark-on-surface-variant max-w-md">
            Adaptive traffic light optimization for calmer, cleaner city corridors.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-6">
          {FOOTER_LINKS.map((link) => (
            <a
              key={link.label}
              {...(link.href.startsWith('/') ? linkProps(link.href) : { href: link.href })}
              className="font-label text-label-sm uppercase text-dark-on-surface-variant hover:text-dark-on-surface"
            >
              {link.label}
            </a>
          ))}
        </div>
      </div>

      {/* Wordmark that rises and tightens as the footer scrolls into view. */}
      <div aria-hidden="true" className="max-w-7xl mx-auto mt-10 pb-6 select-none">
        <div
          className="font-display italic leading-[1.3] text-[22vw] md:text-[17vw] -mt-[2vw] whitespace-nowrap bg-gradient-to-b from-dark-primary via-dark-primary/50 to-transparent bg-clip-text text-transparent will-change-transform"
          style={{
            transform: 'translate3d(0, calc((1 - var(--p)) * 45%), 0)',
            letterSpacing: 'calc((1 - var(--p)) * 0.12em - 0.02em)',
            opacity: 'calc(0.1 + 0.9 * var(--p))',
          }}
        >
          Traffiq
        </div>
      </div>
    </footer>
  )
}
