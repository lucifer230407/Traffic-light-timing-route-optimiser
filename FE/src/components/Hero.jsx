import { useEffect, useRef, useState } from 'react'
import { Icon, PulseDot } from './Shared.jsx'

const HERO_IMAGE =
  'https://lh3.googleusercontent.com/aida/ALJJyrCsI_cvfDz8y0HLMFG3gyPRmnuoaFGn1X0pKngbGn3-p2gDbqqaOCy92AflcIuhdp8-6rp2bLHdBjJmcfvMxfJyrnvVeuA15z8N5_nv_GlIqT_7h6pgxHp6HeE_BLEI40xAz18YLwEb73WJD2dVzamQ2h5zmKm6NdA3IB70qEfTwbOgfZLSE8GkE84wv_PEacjaLHZVzrlgdOBkFXov7tlZXhadT7NzI9QrH0fr2ZuYoe74Qi16kFkzG3sqDfBR5wx2vxU'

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
