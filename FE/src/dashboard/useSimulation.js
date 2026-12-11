import { useCallback, useEffect, useRef, useState } from 'react'

const SIGNAL_TICK_MS = 1000
const PLAYBACK_TICK_MS = 100
const STOP_LINE_M = 12

// Signal states and traffic counts once a second. Traffic itself is animated by the map
// (MapView) on its own canvas, so it never re-renders React.
export function useLiveNetwork(network) {
  const read = useCallback(
    () => ({ lights: network.snapshot(), vehicles: network.vehicles.map((v) => ({ waiting: v.waiting })) }),
    [network],
  )
  const [frame, setFrame] = useState(read)
  const refresh = useCallback(() => setFrame(read()), [read])

  useEffect(() => {
    const id = setInterval(refresh, SIGNAL_TICK_MS)
    return () => clearInterval(id)
  }, [refresh])

  return { ...frame, refresh }
}

function buildSegments(graph, path) {
  const end = path[path.length - 1]
  const endSignal = graph.nodeSignal[end]
  const segs = []
  for (let i = 0; i < path.length - 1; i++) {
    const edge = graph.getEdge(path[i], path[i + 1])
    const signal = graph.signalEntered(path[i], path[i + 1])
    const queue = signal && signal !== endSignal ? signal : null
    segs.push({ edge, signal: queue, stopAt: queue ? Math.max(0, 1 - STOP_LINE_M / Math.max(edge.length, 1)) : 1 })
  }
  return segs
}

const IDLE = { position: null, running: false, status: 'idle', step: 0, elapsed: 0, waited: 0, waitingAt: null, clock: null }

// Drives one car along the chosen route on a simulation clock that starts at the route's
// departure time, so its stops match the router's prediction. While a trip is in progress
// the whole map runs on that clock.
export function usePlayback(network, route) {
  const [speed, setSpeed] = useState(10)
  const [view, setView] = useState(IDLE)
  const sim = useRef(null)
  const speedRef = useRef(speed)
  useEffect(() => {
    speedRef.current = speed
  }, [speed])

  const publish = useCallback(
    (s, running) => {
      const seg = s.segs[s.i]
      const [lat, lon] = network.graph.pointAlong(seg.edge, s.progress)
      setView({
        position: { lat, lon, waiting: Boolean(s.waitingAt) },
        running,
        status: s.done ? 'arrived' : s.waitingAt ? 'waiting' : running ? 'driving' : s.started ? 'paused' : 'ready',
        step: s.i,
        elapsed: s.t,
        waited: s.waited,
        waitingAt: s.waitingAt,
        clock: s.started ? s.departure + s.t : null,
      })
    },
    [network],
  )

  const stopTimer = () => {
    clearInterval(sim.current?.timer)
    if (sim.current) sim.current.timer = null
  }

  const reset = useCallback(() => {
    stopTimer()
    network.setClock(null)
    if (!route || route.path.length < 2) {
      sim.current = null
      setView(IDLE)
      return
    }
    const segs = buildSegments(network.graph, route.path)
    sim.current = { segs, departure: route.departure, i: 0, progress: 0, t: 0, waited: 0, cleared: false, waitingAt: null, done: false, started: false, timer: null }
    publish(sim.current, false)
  }, [network, route, publish])

  useEffect(() => {
    reset()
    return () => {
      stopTimer()
      network.setClock(null)
    }
  }, [reset, network])

  const pause = useCallback(() => {
    if (!sim.current) return
    stopTimer()
    publish(sim.current, false)
  }, [publish])

  const advance = useCallback(
    (s, dt) => {
      while (dt > 1e-9 && !s.done) {
        const seg = s.segs[s.i]
        const time = Math.max(seg.edge.time, 0.1)
        if (seg.signal && !s.cleared && s.progress >= seg.stopAt) {
          // At the stop line: go only if the light is green when we'd reach the junction.
          const arrival = s.departure + s.t + (1 - seg.stopAt) * time
          if (network.stateOf(seg.signal, arrival) === 'green') {
            s.cleared = true
            s.waitingAt = null
          } else {
            s.waitingAt = seg.signal
            s.t += dt
            s.waited += dt
            return
          }
        }
        const target = seg.signal && !s.cleared ? seg.stopAt : 1
        const needed = (target - s.progress) * time
        const step = Math.min(dt, needed)
        s.progress += step / time
        s.t += step
        dt -= step
        if (s.progress >= 1 - 1e-9) {
          if (s.i === s.segs.length - 1) {
            s.progress = 1
            s.done = true
          } else {
            s.i += 1
            s.progress = 0
            s.cleared = false
          }
        }
      }
    },
    [network],
  )

  const play = useCallback(() => {
    const s = sim.current
    if (!s || s.timer) return
    if (s.done) {
      reset()
      return
    }
    s.started = true
    s.timer = setInterval(() => {
      advance(s, (PLAYBACK_TICK_MS / 1000) * speedRef.current)
      network.setClock(s.departure + s.t)
      if (s.done) {
        stopTimer()
        network.setClock(null)
        publish(s, false)
        return
      }
      publish(s, true)
    }, PLAYBACK_TICK_MS)
    network.setClock(s.departure + s.t)
    publish(s, true)
  }, [advance, network, publish, reset])

  return { ...view, speed, setSpeed, play, pause, reset, totalSteps: route ? route.path.length - 1 : 0 }
}
