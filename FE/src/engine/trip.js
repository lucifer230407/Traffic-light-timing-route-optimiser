// One car driving a planned route on the simulation clock. Used by the dashboard's trip
// playback and by the tests that check playback matches the router's prediction.

const STOP_LINE_M = 12

export class Trip {
  constructor(network, path, departure) {
    this.network = network
    const g = network.graph
    const end = path[path.length - 1]
    const endSignal = g.nodeSignal[end]
    this.segs = []
    for (let i = 0; i < path.length - 1; i++) {
      const edge = g.getEdge(path[i], path[i + 1])
      const signal = g.signalEntered(path[i], path[i + 1])
      const queue = signal && signal !== endSignal && path[i + 1] !== end ? signal : null
      this.segs.push({ edge, signal: queue, group: Math.max(edge.group, 0), stopAt: queue ? Math.max(0, 1 - STOP_LINE_M / Math.max(edge.length, 1)) : 1 })
    }
    this.departure = departure
    this.i = 0
    this.progress = 0
    this.t = 0
    this.waited = 0
    this.cleared = false
    this.waitingAt = null
    this.done = false
    this.segTime = this._driveTime()
  }

  // Drive time of the current segment, fixed when the car enters it (as the router assumes).
  _driveTime() {
    return Math.max(this.network.graph.edgeTime(this.segs[this.i].edge, this.departure + this.t), 0.1)
  }

  get clock() {
    return this.departure + this.t
  }

  position() {
    return this.network.graph.pointAlong(this.segs[this.i].edge, this.progress)
  }

  advance(dt) {
    while (dt > 1e-9 && !this.done) {
      const seg = this.segs[this.i]
      const time = this.segTime
      if (seg.signal && !this.cleared && this.progress >= seg.stopAt) {
        // At the stop line: go only if the light is green when we'd reach the junction.
        const arrival = this.clock + (1 - seg.stopAt) * time
        if (this.network.stateOf(seg.signal, arrival, seg.group) === 'green') {
          this.cleared = true
          this.waitingAt = null
        } else {
          this.waitingAt = seg.signal
          // Jump straight to the next green so playback matches the prediction exactly.
          const light = this.network.graph.trafficLights[seg.signal]
          const wait = light.isManual ? Infinity : this.network.graph.redWait(light, arrival, seg.group)
          const step = Number.isFinite(wait) && wait > 1e-9 ? Math.min(dt, wait) : Math.min(dt, 0.25)
          this.t += step
          this.waited += step
          dt -= step
          continue
        }
      }
      const target = seg.signal && !this.cleared ? seg.stopAt : 1
      const step = Math.min(dt, (target - this.progress) * time)
      this.progress += step / time
      this.t += step
      dt -= step
      if (this.progress >= 1 - 1e-9) {
        if (this.i === this.segs.length - 1) {
          this.progress = 1
          this.done = true
        } else {
          this.i += 1
          this.progress = 0
          this.cleared = false
          this.segTime = this._driveTime()
        }
      }
    }
  }
}
