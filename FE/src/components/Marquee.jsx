const ITEMS = [
  { text: 'CORRIDOR 01 · ELM & 4TH · 14.2s AVG DELAY', dot: 'bg-accent' },
  { text: 'CORRIDOR 02 · BROADWAY & 9TH · 96% FLOW', dot: 'bg-dark-secondary' },
  { text: 'CORRIDOR 03 · MARKET ST · TRANSIT PRIORITY ARMED', dot: 'bg-accent' },
  { text: 'CORRIDOR 04 · CIVIC PLAZA · 200ms LOOP ACTIVE', dot: 'bg-dark-secondary' },
]

// Items are rendered twice so the -50% scroll loops seamlessly.
export default function Marquee() {
  return (
    <div
      className="marquee-wrap w-full bg-dark-surface-container-lowest border-y border-dark-outline-variant/40 py-3 overflow-hidden select-none"
      aria-hidden="true"
    >
      <div className="animate-marquee flex items-center gap-10 whitespace-nowrap w-max">
        {[...ITEMS, ...ITEMS].map((item, i) => (
          <span key={i} className="inline-flex items-center gap-2 font-mono text-mono-md text-dark-on-surface-variant">
            <span className={`w-1.5 h-1.5 rounded-full ${item.dot}`}></span>
            {item.text}
          </span>
        ))}
      </div>
    </div>
  )
}
