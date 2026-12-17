export type Point = { latitude: number, longitude: number }
type Pin = Point & { id?: number, joinCluster?: boolean, clusterId?: number, rotate?: number, iconPath?: string, title?: string }
type Cluster = { clusterId: number, center: { lat: number, lng: number }, markerIds: number[] }
type ClusterOptions = { gridSize?: number, zoomOnClick?: boolean, enableDefaultStyle?: boolean }
type Arc = { id: number, start: Point, end: Point, pass?: Point, angle?: number, width?: number, color?: string }
type Ground = { id: number, src: string, bounds: { southwest: Point, northeast: Point }, opacity?: number, zIndex?: number, visible?: boolean }
type Motion = { markerId: number, path?: Point[], destination?: Point, autoRotate?: boolean, duration?: number, rotate?: number, animationEnd?: () => void }

function check (ok: unknown, message: string): asserts ok {
  if (!ok) throw Error(message)
}
function coords (p: Point) {
  check(p && Number.isFinite(p.longitude) && Number.isFinite(p.latitude) && Math.abs(p.longitude) <= 180 &&
    Math.abs(p.latitude) <= 90, 'invalid coordinates')
  return { latitude: p.latitude, longitude: p.longitude }
}
function numberId (id: unknown) {
  check(Number.isSafeInteger(id), 'invalid id')
  return id as number
}
function image (uri: string) {
  check(typeof uri === 'string' && /^(https:\/\/[^/\s]+\/|data:image\/(?:png|jpeg|webp);base64,)/i.test(uri), 'expected HTTPS or inline image')
  return uri
}
const rad = Math.PI / 180
const mercator = (lat: number) => Math.asinh(Math.tan(Math.max(-85.051, Math.min(85.051, lat)) * rad)) / rad
const latitude = (y: number) => Math.atan(Math.sinh(y * rad)) / rad

// Fit a circle in the same projection as the map. A supplied pass point
// disambiguates the two arcs between the endpoints.
export function arcPoints (a: Arc) {
  const start = coords(a.start), end = coords(a.end)
  const x = start.longitude, y = mercator(start.latitude)
  const dx = end.longitude - x, dy = mercator(end.latitude) - y
  const length = Math.hypot(dx, dy)
  check(length > 0 && Math.abs(dx) < 180, 'invalid arc endpoints')
  let cx: number, cy: number, sweep: number, via: number | undefined
  if (a.pass) {
    const p = coords(a.pass)
    const px = p.longitude - x, py = mercator(p.latitude) - y
    const det = 2 * (dx * py - dy * px)
    check(Math.abs(det) > 1e-14, 'collinear arc')
    cx = (length ** 2 * py - (px ** 2 + py ** 2) * dy) / det
    cy = ((px ** 2 + py ** 2) * dx - length ** 2 * px) / det
    sweep = Math.atan2(dy - cy, dx - cx) - Math.atan2(-cy, -cx)
    if (sweep * det > 0) sweep -= Math.sign(det) * 2 * Math.PI
    via = Math.atan2(py - cy, px - cx) - Math.atan2(-cy, -cx)
    if (via * det > 0) via -= Math.sign(det) * 2 * Math.PI
  } else {
    sweep = (a.angle ?? 0) * rad
    check(Number.isFinite(sweep) && Math.abs(sweep) < 2 * Math.PI, 'invalid arc angle')
    if (!sweep) return [start, end]
    const factor = 0.5 / Math.tan(sweep / 2)
    cx = dx / 2 - factor * dy
    cy = dy / 2 + factor * dx
  }
  return Array.from({ length: 65 }, (_, i) => {
    if (!i) return start
    if (i === 64) return end
    // Split the discretization at the requested pass point so the polyline
    // includes it even when the two parts have different angular lengths.
    const t = via === undefined ? sweep * i / 64
      : i <= 32 ? via * i / 32 : via + (sweep - via) * (i - 32) / 32
    return coords({ longitude: x + cx * (1 - Math.cos(t)) + cy * Math.sin(t),
      latitude: latitude(y + cy * (1 - Math.cos(t)) - cx * Math.sin(t)) })
  })
}

export class MapFeatures {
  private markers = new Map<number, Pin>()
  private removed = new Set<number>()
  private cleared = false
  private animations = new Map<number, () => void>()
  private cluster?: ClusterOptions
  private listeners = new Map<string, Set<Function>>()
  private signature = ''
  private disposed = false
  readonly arcs = new Map<number, { points: Point[], width: number, color: string }>()
  readonly overlays = new Map<number, Ground>()
  offset = [0.5, 0.5]
  icon = ''
  constructor (private base: () => Pin[], private changed: () => void) {}
  dispose () {
    this.disposed = true
    this.listeners.clear()
    for (const cancel of this.animations.values()) cancel()
  }

  private pins () {
    const result = this.cleared ? [] : this.base().filter(m =>
      m.id == null || (!this.markers.has(m.id) && !this.removed.has(m.id)))
    return result.concat([...this.markers.values()])
  }

  private animate (m: Motion, along: boolean) {
    const id = numberId(m.markerId)
    const pin = this.pins().find(p => p.id === id)
    check(pin, 'marker not found')
    const duration = m.duration ?? 1000
    check(Number.isFinite(duration) && duration >= 0 && duration <= 3600000, 'invalid duration')
    const path = along ? m.path : [pin, m.destination!]
    check(Array.isArray(path) && path.length > 1 && path.length <= 10000, 'invalid path')
    const points = path.map(coords)
    const distances = [0]
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i]
      distances.push(distances[i - 1] + Math.hypot((b.longitude - a.longitude) * Math.cos(a.latitude * rad), b.latitude - a.latitude))
    }
    this.animations.get(id)?.()
    return new Promise<void>((resolve, reject) => {
      const started = Date.now()
      let timer: ReturnType<typeof setTimeout>, index = 1
      this.animations.set(id, () => {
        clearTimeout(timer)
        this.animations.delete(id)
        reject(Error('marker animation cancelled'))
      })
      const frame = () => {
        const t = duration ? Math.min(1, (Date.now() - started) / duration) : 1
        const distance = t * distances[distances.length - 1]
        while (index < points.length - 1 && distances[index] <= distance) index++
        const a = points[index - 1], b = points[index]
        const f = t === 1 ? 1 : (distance - distances[index - 1]) / (distances[index] - distances[index - 1] || 1)
        const dx = b.longitude - a.longitude, dy = b.latitude - a.latitude
        this.markers.set(id, { ...pin, latitude: a.latitude + dy * f, longitude: a.longitude + dx * f,
          rotate: m.autoRotate ? Math.atan2(dx * Math.cos(a.latitude * rad), dy) / rad : (pin.rotate || 0) + (m.rotate || 0) * t })
        this.changed()
        if (t < 1) timer = setTimeout(frame, 32)
        else {
          this.animations.delete(id)
          resolve()
          m.animationEnd?.()
        }
      }
      frame()
    })
  }

  group (span: number, width: number) {
    const pins = this.pins()
    const clusters: Cluster[] = []
    if (!this.cluster) return { pins, clusters }
    const step = span * (this.cluster.gridSize || 60) / width
    const cells = new Map<string, Pin[]>()
    for (const pin of pins) {
      if (!pin.joinCluster || pin.id == null) continue
      const key = Math.floor((pin.longitude + 180) / step) + ':' + Math.floor((mercator(pin.latitude) + 180) / step)
      if (!cells.has(key)) cells.set(key, [])
      cells.get(key)!.push(pin)
    }
    const hidden = new Set<number>()
    for (const group of cells.values()) {
      if (group.length < 2) continue
      const markerIds = group.map(p => p.id!)
      markerIds.forEach(id => hidden.add(id))
      const lat = group.reduce((sum, p) => sum + p.latitude, 0) / group.length
      const lng = group.reduce((sum, p) => sum + p.longitude, 0) / group.length
      clusters.push({ clusterId: clusters.length + 1, center: { lat, lng }, markerIds })
    }
    return { pins: pins.filter(p => p.id == null || !hidden.has(p.id)), clusters }
  }

  announce (clusters: Cluster[]) {
    if (!this.cluster) return
    const signature = JSON.stringify(clusters)
    if (signature === this.signature) return
    this.signature = signature
    this.listeners.get('markerClusterCreate')?.forEach(callback => callback({ clusters }))
  }

  tap (cluster: Cluster) {
    this.listeners.get('markerClusterClick')?.forEach(callback => callback({ cluster }))
    if (this.cluster?.zoomOnClick === false) return []
    return this.pins().filter(pin => pin.id != null && cluster.markerIds.includes(pin.id)).map(coords)
  }

  get defaultStyle () { return this.cluster?.enableDefaultStyle !== false }

  command = (name: string, options: unknown) => {
    if (this.disposed) throw Error('map closed')
    switch (name) {
      case 'on': {
        const { event, callback } = options as { event: string, callback: Function }
        check(['markerClusterCreate', 'markerClusterClick'].includes(event) && typeof callback === 'function', 'invalid cluster event')
        if (!this.listeners.has(event)) this.listeners.set(event, new Set())
        this.listeners.get(event)!.add(callback)
        return
      }
      case 'initMarkerCluster': {
        const { gridSize = 60, zoomOnClick, enableDefaultStyle } = options as ClusterOptions
        check(Number.isFinite(gridSize) && gridSize > 0, 'invalid grid size')
        this.cluster = { gridSize, zoomOnClick, enableDefaultStyle }
        this.signature = ''
        break
      }
      case 'addMarkers': {
        const { markers, clear } = options as { markers: Pin[], clear?: boolean }
        check(Array.isArray(markers), 'missing markers')
        for (const marker of markers) {
          numberId(marker.id)
          coords(marker)
          if (marker.iconPath) image(marker.iconPath)
        }
        if (clear) {
          for (const cancel of this.animations.values()) cancel()
          this.markers.clear()
          this.cleared = true
        }
        for (const marker of markers) {
          this.animations.get(marker.id!)?.()
          this.markers.set(marker.id!, { ...marker })
        }
        break
      }
      case 'removeMarkers': {
        const { markerIds } = options as { markerIds: number[] }
        check(Array.isArray(markerIds), 'missing markerIds')
        for (const id of markerIds.map(numberId)) {
          this.animations.get(id)?.()
          this.removed.add(id)
          this.markers.delete(id)
        }
        break
      }
      case 'translateMarker':
      case 'moveAlong': return this.animate(options as Motion, name === 'moveAlong')
      case 'setCenterOffset': {
        const { offset } = options as { offset: number[] }
        check(Array.isArray(offset) && offset.length === 2 && offset.every(n => Number.isFinite(n) && n > 0 && n < 1), 'invalid offset')
        this.offset = [...offset]
        break
      }
      case 'setLocMarkerIcon':
        this.icon = image((options as { iconPath: string }).iconPath)
        break
      case 'addArc': {
        const arc = options as Arc
        const id = numberId(arc.id)
        check(!this.arcs.has(id), 'duplicate arc')
        this.arcs.set(id, { points: arcPoints(arc), width: arc.width ?? 3, color: arc.color ?? '#3158d5' })
        break
      }
      case 'removeArc':
        check(this.arcs.delete(numberId((options as Arc).id)), 'arc not found')
        break
      case 'addGroundOverlay':
      case 'updateGroundOverlay': {
        const layer = options as Ground
        const id = numberId(layer.id)
        check(this.overlays.has(id) === (name === 'updateGroundOverlay'), 'overlay id conflict')
        const southwest = coords(layer.bounds.southwest), northeast = coords(layer.bounds.northeast)
        const opacity = layer.opacity ?? 1
        check(southwest.latitude < northeast.latitude && southwest.longitude < northeast.longitude &&
          Number.isFinite(opacity) && opacity >= 0 && opacity <= 1, 'invalid overlay')
        this.overlays.set(id, { id, src: image(layer.src), visible: layer.visible, opacity, zIndex: layer.zIndex, bounds: { northeast, southwest } })
        break
      }
      case 'removeGroundOverlay':
        check(this.overlays.delete(numberId((options as Ground).id)), 'overlay not found')
        break
      default: throw Error('map method not supported')
    }
    this.changed()
  }
}
