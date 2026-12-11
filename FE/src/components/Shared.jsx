import { linkProps } from '../lib/router.js'

// Small building blocks reused across sections.

export function Icon({ name, className = '' }) {
  return (
    <span className={`material-symbols-outlined ${className}`} aria-hidden="true">
      {name}
    </span>
  )
}

export function PulseDot({ dotClassName = 'bg-accent', ariaHidden = true }) {
  return (
    <span className="relative flex w-2 h-2 shrink-0" aria-hidden={ariaHidden || undefined}>
      <span className="animate-signal-pulse absolute inset-0 rounded-full bg-accent"></span>
      <span className={`relative inline-flex w-2 h-2 rounded-full shrink-0 ${dotClassName}`}></span>
    </span>
  )
}

export function WaveDivider({ delay }) {
  return (
    <div aria-hidden="true" className="relative w-full h-px bg-dark-outline-variant/40 overflow-hidden">
      <div
        className="wave-beam absolute top-0 left-0 h-px w-1/4 bg-gradient-to-r from-transparent via-accent to-transparent"
        style={delay ? { animationDelay: delay } : undefined}
      ></div>
    </div>
  )
}

export function ArrowLink({ href, children }) {
  return (
    <a
      {...(href.startsWith('/') ? linkProps(href) : { href })}
      className="group inline-flex items-center gap-2 font-label text-label-lg text-dark-primary hover:text-dark-secondary transition-colors duration-state-change"
    >
      <span>{children}</span>
      <Icon
        name="arrow_forward"
        className="text-[18px] transition-transform duration-state-change group-hover:translate-x-1"
      />
    </a>
  )
}
