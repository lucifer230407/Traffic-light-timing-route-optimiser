import { useEffect, useLayoutEffect, useRef } from 'react'

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

/**
 * Calls onProgress(p) with how far the user has scrolled through `ref`'s element, and
 * writes it to the element's --p CSS variable (0..1):
 *  - 'through' (default): 0 when its top reaches the bottom of the viewport, 1 when its
 *    bottom leaves the top. For parallax on normal blocks.
 *  - 'enter': 0 when its top reaches the bottom of the viewport, 1 once it is fully in
 *    view. For things that should finish animating as they arrive (e.g. the footer).
 *  - 'sticky': 0 when its top hits the top of the viewport, 1 when its bottom hits the
 *    bottom. For tall sections with a sticky stage.
 * Runs once per animation frame while scrolling and never re-renders React.
 *
 * With `decorative: true`, visitors who prefer reduced motion get the finished state
 * (p = 1) instead of a scroll-linked animation.
 */
export function useScrollProgress(ref, onProgress, mode = 'through', { decorative = false } = {}) {
  const cb = useRef(onProgress)
  useLayoutEffect(() => {
    cb.current = onProgress
  })

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (decorative && reducedMotion()) {
      el.style.setProperty('--p', '1')
      cb.current?.(1)
      return
    }
    let raf = 0
    const update = () => {
      raf = 0
      const r = el.getBoundingClientRect()
      const vh = window.innerHeight
      let p
      if (mode === 'sticky') p = -r.top / Math.max(r.height - vh, 1)
      else if (mode === 'enter') p = (vh - r.top) / Math.max(Math.min(r.height, vh), 1)
      else p = (vh - r.top) / (vh + r.height)
      const clamped = Math.min(Math.max(p, 0), 1)
      el.style.setProperty('--p', clamped.toFixed(4))
      cb.current?.(clamped)
    }
    const request = () => {
      if (!raf) raf = requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', request, { passive: true })
    window.addEventListener('resize', request)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('scroll', request)
      window.removeEventListener('resize', request)
    }
  }, [ref, mode, decorative])
}
