import { useCallback, useEffect, useRef, useState } from 'react'
import { Trip } from '../engine/trip.js'

const SIGNAL_TICK_MS = 1000
const PLAYBACK_TICK_MS = 100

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

const IDLE = { position: null, running: false, status: 'idle', step: 0, elapsed: 0, waited: 0, waitingAt: null, clock: null }

// Drives one car along the chosen route on a simulation clock that starts at the route's
// departure time, so its stops match the router's prediction. While a trip is in progress
// the whole map runs on that clock.
export function usePlayback(network, route) {
  const [speed, setSpeed] = useState(10)
  const [view, setView] = useState(IDLE)
  const sim = useRef(null) // { trip, started, timer }
  const speedRef = useRef(speed)
  useEffect(() => {
    speedRef.current = speed
  }, [speed])

  const publish = useCallback((s, running) => {
    const { trip } = s
    const [lat, lon] = trip.position()
    setView({
      position: { lat, lon, waiting: Boolean(trip.waitingAt) },
      running,
      status: trip.done ? 'arrived' : trip.waitingAt ? 'waiting' : running ? 'driving' : s.started ? 'paused' : 'ready',
      step: trip.i,
      elapsed: trip.t,
      waited: trip.waited,
      waitingAt: trip.waitingAt,
      clock: s.started ? trip.clock : null,
    })
  }, [])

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
    sim.current = { trip: new Trip(network, route.path, route.departure), started: false, timer: null }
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

  const play = useCallback(() => {
    const s = sim.current
    if (!s || s.timer) return
    if (s.trip.done) {
      reset()
      return
    }
    s.started = true
    s.timer = setInterval(() => {
      s.trip.advance((PLAYBACK_TICK_MS / 1000) * speedRef.current)
      network.setClock(s.trip.clock)
      if (s.trip.done) {
        stopTimer()
        network.setClock(null)
        publish(s, false)
        return
      }
      publish(s, true)
    }, PLAYBACK_TICK_MS)
    network.setClock(s.trip.clock)
    publish(s, true)
  }, [network, publish, reset])

  return { ...view, speed, setSpeed, play, pause, reset, totalSteps: route ? route.path.length - 1 : 0 }
}
