import { useEffect, useRef } from 'react'

const ITEMS = [
  { text: 'CORRIDOR 01 · ELM & 4TH · 14.2s AVG DELAY', dot: 'bg-accent' },
  { text: 'CORRIDOR 02 · BROADWAY & 9TH · 96% FLOW', dot: 'bg-dark-secondary' },
  { text: 'CORRIDOR 03 · MARKET ST · TRANSIT PRIORITY ARMED', dot: 'bg-accent' },
  { text: 'CORRIDOR 04 · CIVIC PLAZA · 200ms LOOP ACTIVE', dot: 'bg-dark-secondary' },
]

const BASE_SPEED = 45 // px per second

// Scroll-reactive ticker: drifts on its own, speeds up with scroll velocity, follows the
// scroll direction, and leans into fast scrolls. Items are rendered twice so the loop is
// seamless. Visitors who prefer reduced motion get a still strip.
export default function Marquee() {
  const wrapRef = useRef(null)
  const trackRef = useRef(null)

  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const wrap = wrapRef.current
    const track = trackRef.current
    let x = 0
    let dir = 1
    let vel = 0
    let lastY = window.scrollY
    let lastT = performance.now()
    let hovered = false
    let visible = true
    let raf

    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting))
    io.observe(wrap)
    const enter = () => (hovered = true)
    const leave = () => (hovered = false)
    wrap.addEventListener('mouseenter', enter)
    wrap.addEventListener('mouseleave', leave)

    const frame = (now) => {
      raf = requestAnimationFrame(frame)
      const dt = Math.min((now - lastT) / 1000, 0.05)
      lastT = now
      const dy = window.scrollY - lastY
      lastY = window.scrollY
      if (Math.abs(dy) > 0.5) dir = Math.sign(dy)
      vel += (dy / Math.max(dt, 0.001) - vel) * 0.12
      if (!visible) return
      const speed = hovered ? 0 : BASE_SPEED + Math.min(Math.abs(vel) * 0.6, 900)
      const half = track.scrollWidth / 2
      x -= speed * dir * dt
      if (x <= -half) x += half
      if (x > 0) x -= half
      const skew = Math.max(-12, Math.min(12, -vel * 0.006))
      track.style.transform = `translate3d(${x.toFixed(1)}px,0,0) skewX(${skew.toFixed(2)}deg)`
    }
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      io.disconnect()
      wrap.removeEventListener('mouseenter', enter)
      wrap.removeEventListener('mouseleave', leave)
    }
  }, [])

  return (
    <div
      ref={wrapRef}
      className="w-full bg-dark-surface-container-lowest border-y border-dark-outline-variant/40 py-3 overflow-hidden select-none"
      aria-hidden="true"
    >
      <div ref={trackRef} className="flex items-center gap-10 pr-10 whitespace-nowrap w-max will-change-transform">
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
