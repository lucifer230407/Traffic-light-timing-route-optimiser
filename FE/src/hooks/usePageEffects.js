import { useEffect, useRef } from 'react'

function prefersReducedMotion() {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
}

// Counts a metric like "-38%" or "200ms" up from zero.
function animateCounter(el) {
  if (el.dataset.counted === 'true') return
  el.dataset.counted = 'true'
  const raw = el.getAttribute('data-count-target') || ''
  const match = raw.match(/^([+-]?)(\d+)(.*)$/)
  if (!match) return
  const [, prefix, digits, suffix] = match
  const target = parseInt(digits, 10)
  let start = null
  function step(ts) {
    if (start === null) start = ts
    const progress = Math.min((ts - start) / 850, 1)
    const eased = 1 - Math.pow(1 - progress, 3)
    el.textContent = progress < 1 ? prefix + Math.round(target * eased) + suffix : raw
    if (progress < 1) requestAnimationFrame(step)
  }
  requestAnimationFrame(step)
}

/**
 * Scroll reveal for [data-reveal] elements, counter roll-up, the top progress bar,
 * and hero parallax. Reveals are armed on first scroll so above-the-fold content
 * never starts hidden.
 */
export function useScrollEffects() {
  const progressBarRef = useRef(null)

  useEffect(() => {
    if (prefersReducedMotion()) return

    const revealTargets = document.querySelectorAll('[data-reveal]')
    const heroMedia = document.getElementById('heroMediaLayer')
    const heroText = document.getElementById('heroTextLayer')
    let armed = false
    let ticking = false
    let rafId

    // Wipe reveals start fully clipped, and Chrome reports a fully clipped element as never
    // intersecting, so those are watched through their parent instead.
    const watched = new Map() // observed element -> reveal targets
    const watchTargetFor = (el) => (el.dataset.reveal?.startsWith('wipe') && el.parentElement ? el.parentElement : el)
    const observer =
      'IntersectionObserver' in window
        ? new IntersectionObserver(
            (entries) => {
              entries.forEach((entry) => {
                if (!entry.isIntersecting) return
                for (const el of watched.get(entry.target) || []) {
                  el.classList.remove('is-pending-reveal')
                  el.classList.add('is-visible')
                  el.querySelectorAll('[data-count-target]').forEach(animateCounter)
                }
                watched.delete(entry.target)
                observer.unobserve(entry.target)
              })
            },
            { threshold: 0.12, rootMargin: '0px 0px -30px 0px' },
          )
        : null

    function armBelowFoldReveals() {
      if (armed || !observer) return
      armed = true
      revealTargets.forEach((el) => {
        if (el.getBoundingClientRect().top > window.innerHeight * 0.95) {
          el.classList.add('is-pending-reveal')
          const target = watchTargetFor(el)
          if (!watched.has(target)) watched.set(target, [])
          watched.get(target).push(el)
          observer.observe(target)
        } else {
          el.classList.add('is-visible')
        }
      })
    }

    function onScroll() {
      armBelowFoldReveals()
      if (ticking) return
      ticking = true
      rafId = requestAnimationFrame(() => {
        const scrollY = window.scrollY || 0
        const maxScroll = Math.max(document.documentElement.scrollHeight - window.innerHeight, 1)
        if (progressBarRef.current) {
          const ratio = Math.min(Math.max(scrollY / maxScroll, 0), 1)
          progressBarRef.current.style.transform = `scaleX(${ratio.toFixed(4)})`
        }
        const clampedY = Math.min(scrollY, 900)
        if (heroMedia) heroMedia.style.transform = `translate3d(0, ${(clampedY * 0.16).toFixed(1)}px, 0) scale(${(1 + clampedY * 0.00028).toFixed(4)})`
        if (heroText) {
          heroText.style.transform = `translate3d(0, ${(-clampedY * 0.08).toFixed(1)}px, 0)`
          heroText.style.opacity = Math.max(1 - clampedY / 680, 0.15).toFixed(3)
        }
        ticking = false
      })
    }

    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      cancelAnimationFrame(rafId)
      observer?.disconnect()
    }
  }, [])

  return progressBarRef
}

/** Cursor spotlight, 3D tilt on .tilt-card, and magnetic pull on .magnetic-cta. */
export function useInteractiveEffects() {
  const spotlightRef = useRef(null)

  useEffect(() => {
    if (prefersReducedMotion()) return
    const cleanups = []
    const listen = (target, type, fn, opts) => {
      target.addEventListener(type, fn, opts)
      cleanups.push(() => target.removeEventListener(type, fn, opts))
    }

    const spotlight = spotlightRef.current
    if (spotlight) {
      listen(
        window,
        'mousemove',
        (e) => {
          spotlight.style.setProperty('--mx', `${e.clientX}px`)
          spotlight.style.setProperty('--my', `${e.clientY}px`)
          spotlight.style.opacity = '1'
        },
        { passive: true },
      )
      listen(document, 'mouseleave', () => {
        spotlight.style.opacity = '0'
      })
    }

    document.querySelectorAll('.tilt-card').forEach((card) => {
      const glare = card.querySelector('.tilt-glare')
      listen(card, 'mousemove', (e) => {
        const rect = card.getBoundingClientRect()
        const x = e.clientX - rect.left
        const y = e.clientY - rect.top
        const rx = (y / rect.height - 0.5) * -5
        const ry = (x / rect.width - 0.5) * 6
        card.style.transform = `perspective(1000px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translateY(-2px)`
        glare?.style.setProperty('--gx', `${x}px`)
        glare?.style.setProperty('--gy', `${y}px`)
      })
      listen(card, 'mouseleave', () => {
        card.style.transform = ''
      })
    })

    document.querySelectorAll('.magnetic-cta').forEach((btn) => {
      listen(btn, 'mousemove', (e) => {
        const rect = btn.getBoundingClientRect()
        const dx = (e.clientX - (rect.left + rect.width / 2)) * 0.22
        const dy = (e.clientY - (rect.top + rect.height / 2)) * 0.22
        btn.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`
      })
      listen(btn, 'mouseleave', () => {
        btn.style.transform = ''
      })
    })

    return () => cleanups.forEach((fn) => fn())
  }, [])

  return spotlightRef
}
