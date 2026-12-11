import { useEffect, useRef, useState } from 'react'
import { Icon, PulseDot } from './Shared.jsx'
import { LINKS } from '../links.js'
import { linkProps } from '../lib/router.js'
import heroImage from '../assets/dakshin-marg-boulevard.jpg'

// Dakshin Marg, Chandigarh. Photo: Biswarup Ganguly, Wikimedia Commons, CC BY 3.0 (credited below).
const HERO_PHOTO_PAGE = 'https://commons.wikimedia.org/wiki/File:Dakshin_Marg_-_NH_5_-_Hallomajra_-_Chandigarh_2016-08-05_6063.JPG'

const NAV_LINK =
  'px-4 py-1.5 rounded-full font-label text-label-sm uppercase text-light-on-primary hover:bg-light-surface-container-lowest/15 transition-colors duration-state-change'

const HEADLINE_LINES = [
  { text: 'The Street', delay: 110 },
  { text: 'Moves', delay: 190 },
  { text: 'In Sync', delay: 270 },
]

// Draws an animated traffic corridor on a hidden canvas and streams it into the <video>.
function useCanvasVideo(canvasRef, videoRef, playingRef) {
  useEffect(() => {
    const canvas = canvasRef.current
    const video = videoRef.current
    if (!canvas || !video) return
    const ctx = canvas.getContext('2d')
    let frame = 0
    let rafId

    const vehicles = Array.from({ length: 18 }, (_, i) => ({
      lane: i % 4,
      pos: (i * 95) % 1280,
      speed: 2.2 + (i % 3) * 0.9,
      warm: i % 2 === 0,
    }))
    const laneY = [470, 515, 560, 605]

    function drawFrame() {
      if (playingRef.current) {
        frame += 1
        ctx.clearRect(0, 0, canvas.width, canvas.height)

        const grad = ctx.createRadialGradient(900, 260, 40, 900, 260, 640)
        grad.addColorStop(0, 'rgba(236, 152, 68, 0.22)')
        grad.addColorStop(1, 'rgba(18, 20, 19, 0.05)')
        ctx.fillStyle = grad
        ctx.fillRect(0, 0, canvas.width, canvas.height)

        vehicles.forEach((v, idx) => {
          const dir = v.lane < 2 ? 1 : -1
          v.pos = (v.pos + dir * v.speed + canvas.width) % canvas.width
          const y = laneY[v.lane]
          const trail = ctx.createLinearGradient(v.pos - dir * 70, y, v.pos, y)
          trail.addColorStop(0, 'rgba(255, 184, 119, 0)')
          trail.addColorStop(1, v.warm ? 'rgba(255, 220, 180, 0.85)' : 'rgba(255, 183, 128, 0.75)')
          ctx.strokeStyle = trail
          ctx.lineWidth = 4
          ctx.lineCap = 'round'
          ctx.beginPath()
          ctx.moveTo(v.pos - dir * 70, y)
          ctx.lineTo(v.pos, y)
          ctx.stroke()

          ctx.fillStyle = '#FFFFFF'
          ctx.beginPath()
          ctx.arc(v.pos, y, 2.5, 0, Math.PI * 2)
          ctx.fill()

          if (idx % 3 === 0) {
            ctx.strokeStyle = 'rgba(255, 183, 128, 0.42)'
            ctx.lineWidth = 1.2
            const bx = v.pos - 14
            const by = y - 10
            const bw = 28
            const bh = 20
            ctx.beginPath()
            ctx.moveTo(bx, by + 5); ctx.lineTo(bx, by); ctx.lineTo(bx + 5, by)
            ctx.moveTo(bx + bw - 5, by); ctx.lineTo(bx + bw, by); ctx.lineTo(bx + bw, by + 5)
            ctx.moveTo(bx, by + bh - 5); ctx.lineTo(bx, by + bh); ctx.lineTo(bx + 5, by + bh)
            ctx.moveTo(bx + bw - 5, by + bh); ctx.lineTo(bx + bw, by + bh); ctx.lineTo(bx + bw, by + bh - 5)
            ctx.stroke()
          }
        })

        const pulse = 0.65 + 0.35 * Math.sin(frame * 0.05)
        ctx.fillStyle = `rgba(236, 152, 68, ${pulse.toFixed(2)})`
        ctx.beginPath()
        ctx.arc(640, 250, 9, 0, Math.PI * 2)
        ctx.fill()

        const angle = (frame * 0.025) % (Math.PI * 2)
        ctx.strokeStyle = 'rgba(255, 183, 128, 0.55)'
        ctx.lineWidth = 1.5
        ctx.beginPath()
        ctx.arc(640, 250, 20, angle, angle + Math.PI * 1.15)
        ctx.stroke()
      }
      rafId = requestAnimationFrame(drawFrame)
    }
    drawFrame()

    if (typeof canvas.captureStream === 'function') {
      try {
        video.srcObject = canvas.captureStream(30)
        video.play().catch(() => {})
      } catch {
        // Streaming unsupported: the poster image stays visible.
      }
    }

    return () => {
      cancelAnimationFrame(rafId)
      video.srcObject = null
    }
  }, [canvasRef, videoRef, playingRef])
}

// 3D traffic signal on the right of the hero. three.js loads after first paint, desktop only.
function HeroSignal3D() {
  const canvasRef = useRef(null)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    if (!window.matchMedia('(min-width: 1024px)').matches) return
    let dispose = null
    let cancelled = false
    const load = () =>
      import('../three/heroSignal.js')
        .then(({ mountHeroSignal }) => {
          if (cancelled) return
          dispose = mountHeroSignal(canvasRef.current)
          setReady(true)
        })
        .catch(() => {})
    const idle = window.requestIdleCallback ? window.requestIdleCallback(load, { timeout: 1200 }) : setTimeout(load, 300)
    return () => {
      cancelled = true
      window.cancelIdleCallback?.(idle)
      clearTimeout(idle)
      dispose?.()
    }
  }, [])
  return (
    <div className={`pointer-events-none absolute inset-y-0 right-0 w-[46%] z-[5] hidden lg:block transition-opacity duration-1000 ${ready ? 'opacity-100' : 'opacity-0'}`} aria-hidden="true">
      <canvas ref={canvasRef} className="w-full h-full" />
    </div>
  )
}

export default function Hero() {
  const canvasRef = useRef(null)
  const videoRef = useRef(null)
  const playingRef = useRef(true)
  const [isPlaying, setIsPlaying] = useState(true)

  useCanvasVideo(canvasRef, videoRef, playingRef)

  function toggleVideo() {
    const next = !isPlaying
    playingRef.current = next
    setIsPlaying(next)
    if (next) videoRef.current?.play().catch(() => {})
    else videoRef.current?.pause()
  }

  return (
    <section className="relative min-h-screen w-full overflow-hidden bg-dark-background text-dark-on-background flex flex-col justify-between">
      {/* Background image + live canvas video */}
      <div id="heroMediaLayer" className="absolute inset-0 z-0 will-change-transform">
        <img
          src={heroImage}
          alt="Traffic on tree-lined Dakshin Marg, Chandigarh"
          className="w-full h-full object-cover object-center"
        />
        <canvas ref={canvasRef} width="1280" height="720" className="hidden" aria-hidden="true"></canvas>
        <video
          ref={videoRef}
          autoPlay
          muted
          loop
          playsInline
          className="absolute inset-0 w-full h-full object-cover opacity-80 mix-blend-screen pointer-events-none"
        ></video>
        <div className="absolute inset-0 bg-gradient-to-r from-dark-background/85 via-dark-background/50 to-dark-background/25"></div>
        <div className="absolute inset-0 bg-gradient-to-t from-dark-background/75 via-transparent to-dark-background/55"></div>
      </div>

      <HeroSignal3D />

      {/* Header */}
      <header className="relative z-20 w-full max-w-7xl mx-auto px-6 md:px-10 pt-6 pb-4 flex items-center justify-between gap-4">
        <a
          href="#"
          className="flex items-center gap-2.5 group focus-visible:outline focus-visible:outline-2 focus-visible:outline-light-on-primary rounded-full px-1"
        >
          <span className="font-display italic text-headline-md text-light-on-primary tracking-tight">Traffiq</span>
          <span className="w-2 h-2 rounded-full bg-accent" aria-hidden="true"></span>
        </a>

        <nav
          aria-label="Primary navigation"
          className="hidden lg:flex items-center gap-1 rounded-full bg-light-surface-container-lowest/15 backdrop-blur-md border border-light-surface-container-lowest/25 px-2 py-1.5"
        >
          <a href="#how-it-works" className={NAV_LINK}>How It Works</a>
          <a href="#corridors" className={NAV_LINK}>Corridors</a>
          <a href="#optimizer" className={NAV_LINK}>Live Demo</a>
          <a {...linkProps(LINKS.dashboard)} className={NAV_LINK}>Chandigarh Map</a>
          <span className="w-px h-4 bg-light-surface-container-lowest/25 mx-1" aria-hidden="true"></span>
          <button
            type="button"
            onClick={() => document.getElementById('how-it-works')?.scrollIntoView({ behavior: 'smooth' })}
            aria-label="Jump to project overview"
            className="w-8 h-8 rounded-full inline-flex items-center justify-center text-light-on-primary hover:bg-light-surface-container-lowest/15 transition-colors duration-state-change"
          >
            <Icon name="menu" className="text-[18px]" />
          </button>
        </nav>

        <div className="flex items-center gap-3">
          <a
            href="#how-it-works"
            className="hidden sm:inline-flex items-center justify-center rounded-full bg-light-surface-container-lowest/15 backdrop-blur-md border border-light-surface-container-lowest/25 px-5 py-2.5 font-label text-label-lg text-light-on-primary hover:bg-light-surface-container-lowest/25 transition-colors duration-state-change"
          >
            For Cities
          </a>
          <a
            {...linkProps(LINKS.dashboard)}
            className="magnetic-cta inline-flex items-center justify-center gap-2 rounded-full bg-dark-primary text-dark-on-primary px-4 sm:px-5 py-2.5 font-label text-label-lg shadow-sm hover:opacity-90 transition-all duration-state-change focus-visible:outline focus-visible:outline-2 focus-visible:outline-dark-primary"
          >
            <span>Launch Live Optimizer</span>
            <span className="w-2 h-2 rounded-full bg-dark-on-primary shrink-0" aria-hidden="true"></span>
          </a>
        </div>
      </header>

      {/* Hero copy */}
      <main className="relative z-10 w-full max-w-7xl mx-auto px-6 md:px-10 my-auto py-12">
        <div id="heroTextLayer" className="max-w-2xl flex flex-col gap-5 will-change-transform">
          <p
            className="font-label text-label-sm uppercase text-light-on-primary/90 tracking-widest hero-line-in"
            style={{ '--line-delay': '40ms' }}
          >
            Adaptive Urban Signal Intelligence
          </p>

          <h1 className="font-display text-display-lg-mobile md:text-display-lg text-light-on-primary uppercase leading-none text-balance">
            {HEADLINE_LINES.map((line) => (
              <span key={line.text} className="block overflow-hidden">
                <span className="block hero-line-in" style={{ '--line-delay': `${line.delay}ms` }}>
                  {line.text}
                </span>
              </span>
            ))}
            <span className="block overflow-hidden -mt-2 md:-mt-3">
              <span
                className="block italic lowercase font-normal text-dark-secondary hero-line-in"
                style={{ letterSpacing: '0px', '--line-delay': '360ms' }}
              >
                Without the wait
              </span>
            </span>
          </h1>

          <p
            className="font-body text-body-lg text-light-on-primary/90 max-w-md text-pretty hero-line-in"
            style={{ '--line-delay': '440ms' }}
          >
            We build signal timing the way cities earn trust. Second by second, with live vision, clearing
            congestion before it forms.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2 hero-line-in" style={{ '--line-delay': '520ms' }}>
            <a
              {...linkProps(LINKS.dashboard)}
              className="inline-flex items-center gap-2 rounded-full bg-dark-primary text-dark-on-primary px-6 py-3 font-label text-label-lg shadow-sm hover:opacity-90 transition-opacity duration-state-change focus-visible:outline focus-visible:outline-2 focus-visible:outline-dark-primary"
            >
              <Icon name="map" className="text-[18px]" />
              <span>Find the fastest route in Chandigarh</span>
            </a>
            <a
              href="#optimizer"
              className="inline-flex items-center gap-2 rounded-full bg-light-surface-container-lowest/15 backdrop-blur-md border border-light-surface-container-lowest/25 px-5 py-3 font-label text-label-lg text-light-on-primary hover:bg-light-surface-container-lowest/25 transition-colors duration-state-change"
            >
              See the timing demo
            </a>
          </div>
        </div>
      </main>

      {/* Footer bar */}
      <div className="relative z-10 w-full max-w-7xl mx-auto px-6 md:px-10 pb-8 flex items-center justify-between">
        <div className="hidden sm:flex items-center gap-2 rounded-full bg-dark-surface/65 backdrop-blur-md border border-light-surface-container-lowest/20 px-3.5 py-1.5">
          <PulseDot />
          <span className="font-mono text-mono-md tabular-nums text-light-on-primary">VIDEO STREAM · CORRIDOR 04</span>
        </div>

        <a
          href="#how-it-works"
          aria-label="Scroll to project introduction"
          className="mx-auto sm:mx-0 inline-flex items-center justify-center w-10 h-10 rounded-full text-light-on-primary/85 hover:text-light-on-primary hover:bg-light-surface-container-lowest/10 transition-colors duration-state-change"
        >
          <Icon name="keyboard_arrow_down" className="text-[24px] animate-float-cue" />
        </a>

        <div className="flex items-center gap-3">
        <a
          href={HERO_PHOTO_PAGE}
          target="_blank"
          rel="noreferrer noopener"
          className="hidden md:inline font-label text-[10px] text-light-on-primary/55 hover:text-light-on-primary"
        >
          Photo: Biswarup Ganguly, CC BY 3.0
        </a>
        <button
          type="button"
          onClick={toggleVideo}
          className="inline-flex items-center gap-2 rounded-full bg-dark-surface-container border border-dark-outline-variant px-4 py-1.5 font-label text-label-sm uppercase text-dark-on-surface hover:bg-dark-surface-container-high transition-colors duration-state-change"
        >
          <Icon name={isPlaying ? 'pause' : 'play_arrow'} className="text-[16px]" />
          <span>{isPlaying ? 'Pause Video' : 'Play Video'}</span>
        </button>
        </div>
      </div>
    </section>
  )
}
