// Google encoded-polyline codec (precision 5). Keeps road geometry compact in the bundled network file.

export function encodePolyline(points) {
  let out = ''
  let prevLat = 0
  let prevLon = 0
  const enc = (v) => {
    v = v < 0 ? ~(v << 1) : v << 1
    while (v >= 0x20) {
      out += String.fromCharCode((0x20 | (v & 0x1f)) + 63)
      v >>= 5
    }
    out += String.fromCharCode(v + 63)
  }
  for (const [lat, lon] of points) {
    const la = Math.round(lat * 1e5)
    const lo = Math.round(lon * 1e5)
    enc(la - prevLat)
    enc(lo - prevLon)
    prevLat = la
    prevLon = lo
  }
  return out
}

export function decodePolyline(str) {
  const points = []
  let i = 0
  let lat = 0
  let lon = 0
  const dec = () => {
    let shift = 0
    let result = 0
    let b
    do {
      b = str.charCodeAt(i++) - 63
      result |= (b & 0x1f) << shift
      shift += 5
    } while (b >= 0x20)
    return result & 1 ? ~(result >> 1) : result >> 1
  }
  while (i < str.length) {
    lat += dec()
    lon += dec()
    points.push([lat / 1e5, lon / 1e5])
  }
  return points
}
