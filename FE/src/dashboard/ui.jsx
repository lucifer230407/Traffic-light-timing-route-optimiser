import { Icon } from '../components/Shared.jsx'

const BUTTON_VARIANTS = {
  primary: 'bg-dark-primary text-dark-on-primary hover:opacity-90',
  secondary:
    'bg-dark-surface-container-high text-dark-on-surface border border-dark-outline-variant hover:bg-dark-surface-container-highest',
  ghost: 'text-dark-on-surface-variant hover:text-dark-on-surface hover:bg-dark-surface-container-high',
  danger: 'bg-dark-error-container/60 text-dark-on-error-container border border-dark-error/30 hover:bg-dark-error-container',
}

export function Button({ variant = 'secondary', icon, children, className = '', size = 'md', ...props }) {
  const sizing = size === 'sm' ? 'px-3 py-1.5 text-[13px]' : 'px-4 py-2.5 text-label-lg'
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center gap-1.5 rounded-full font-label font-semibold transition-all duration-state-change disabled:opacity-40 disabled:pointer-events-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-dark-primary ${sizing} ${BUTTON_VARIANTS[variant]} ${className}`}
      {...props}
    >
      {icon && <Icon name={icon} className="text-[18px]" />}
      {children}
    </button>
  )
}

export function Panel({ title, icon, action, children, className = '' }) {
  return (
    <section className={`rounded-lg bg-dark-surface-container border border-dark-outline-variant/50 p-4 flex flex-col gap-3 ${className}`}>
      {title && (
        <header className="flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 font-label text-label-sm uppercase text-dark-on-surface-variant">
            {icon && <Icon name={icon} className="text-[16px] text-dark-primary" />}
            {title}
          </h3>
          {action}
        </header>
      )}
      {children}
    </section>
  )
}

export function Stat({ label, value, tone = 'text-dark-on-surface', hint }) {
  return (
    <div className="rounded-md bg-dark-surface-container-low border border-dark-outline-variant/40 p-3 flex flex-col gap-0.5">
      <span className={`font-mono text-[22px] leading-7 tabular-nums ${tone}`}>{value}</span>
      <span className="font-label text-[11px] uppercase tracking-wider text-dark-on-surface-variant">{label}</span>
      {hint && <span className="font-body text-[12px] text-dark-on-surface-variant/80">{hint}</span>}
    </div>
  )
}
