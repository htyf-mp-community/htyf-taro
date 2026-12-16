// RN touch coordinates are already relative to the window, in logical pixels.
export type Kind = 'tap' | 'double-tap' | 'long-press' | 'force-press' | 'pan' | 'horizontal-drag' | 'vertical-drag' | 'scale'
export type Finger = {
  identifier: number, pageX: number, pageY: number, timestamp: number, force?: number,
  radiusX?: number, radiusY?: number, rotationAngle?: number
}
type Point = { x: number, y: number, time: number }
type Sample = Point & { dx: number, dy: number, vx: number, vy: number, force: number }
export type Detail = { state: number } & Record<string, number>
export type Pointer = ReturnType<typeof pointer>
export type Handler = {
  kind: Kind, tag?: string, simultaneousHandlers?: string[], nativeView?: string,
  notify: (event: Detail) => void, accept: () => boolean, move: (event: Pointer) => boolean
}
const slop = 8
const tapDelay = 300
const pressDelay = 500
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const tap = (h: Handler) => h.kind === 'tap' || h.kind === 'double-tap'
function compatible (a: Handler, b: Handler) {
  return a === b || !!(b.tag && a.simultaneousHandlers?.includes(b.tag)) ||
    !!(a.tag && b.simultaneousHandlers?.includes(a.tag))
}
function pointer (finger: Finger, prev: Finger) {
  return {
    type: 'touchmove', identifier: finger.identifier, timeStamp: finger.timestamp,
    deltaX: finger.pageX - prev.pageX, deltaY: finger.pageY - prev.pageY,
    clientX: finger.pageX, clientY: finger.pageY, radiusX: finger.radiusX ?? 0, radiusY: finger.radiusY ?? 0,
    rotationAngle: finger.rotationAngle ?? 0, force: finger.force ?? 0
  }
}
function center (points: Finger[], time: number, prev?: Sample): Sample {
  const x = points.reduce((sum, p) => sum + p.pageX, 0) / points.length
  const y = points.reduce((sum, p) => sum + p.pageY, 0) / points.length
  const dx = prev ? x - prev.x : 0
  const dy = prev ? y - prev.y : 0
  const dt = prev ? time - prev.time : 0
  const vx = dt > 0 && dx ? dx * 1000 / dt : dt < 90 ? prev?.vx ?? 0 : 0
  const vy = dt > 0 && dy ? dy * 1000 / dt : dt < 90 ? prev?.vy ?? 0 : 0
  return { x, y, dx, dy, vx, vy, time, force: points[0].force ?? 0 }
}
function span (points: Finger[]) {
  if (points.length < 2) return { x: 0, y: 0, distance: 0, angle: 0 }
  const dx = points[1].pageX - points[0].pageX
  const dy = points[1].pageY - points[0].pageY
  return { x: Math.abs(dx), y: Math.abs(dy), distance: Math.hypot(dx, dy), angle: Math.atan2(dy, dx) }
}

// Each outermost handler owns a contest. Nested handlers join in child-first order.
// No gesture state or timers are shared between pages or unrelated view trees.
export class GestureGroup {
  private fingers = new Map<number, Finger>()
  private candidates = new Set<Handler>()
  private active = new Set<Handler>()
  private initial!: Sample
  private last!: Sample
  private origin = span([])
  private press?: ReturnType<typeof setTimeout>
  private pendingTap?: {
    first: Sample, single?: Handler, double: Handler, timer: ReturnType<typeof setTimeout>
  }

  private event (handler: Handler, state: number, p: Sample, count = this.fingers.size): Detail {
    const coords = { state, absoluteX: p.x, absoluteY: p.y }
    if (tap(handler)) return coords
    if (handler.kind === 'force-press') return { ...coords, pressure: p.force }
    const velocity = { velocityX: p.vx, velocityY: p.vy }
    if (handler.kind === 'scale') {
      const now = span([...this.fingers.values()])
      const angle = now.angle - this.origin.angle
      return {
        state, focalX: p.x, focalY: p.y, focalDeltaX: p.dx, focalDeltaY: p.dy, pointerCount: count,
        scale: this.origin.distance ? now.distance / this.origin.distance : 1,
        horizontalScale: this.origin.x ? now.x / this.origin.x : 1,
        verticalScale: this.origin.y ? now.y / this.origin.y : 1,
        rotation: Math.atan2(Math.sin(angle), Math.cos(angle)), ...velocity
      }
    }
    if (handler.kind === 'long-press') {
      return { ...coords, ...velocity, translationX: p.x - this.initial.x, translationY: p.y - this.initial.y }
    }
    return { ...coords, ...velocity, deltaX: p.dx, deltaY: p.dy }
  }

  private cancel (h: Handler) {
    this.candidates.delete(h)
    this.active.delete(h)
    if (!tap(h)) h.notify(this.event(h, 4, this.last))
  }
  private begin (h: Handler) {
    if (!this.candidates.has(h)) return
    if (!h.accept()) return this.cancel(h)
    for (const other of this.candidates) if (!compatible(h, other)) this.cancel(other)
    this.active.add(h)
    h.notify(this.event(h, 1, this.last))
  }
  private resetOrigin (time: number) {
    const points = [...this.fingers.values()]
    this.initial = this.last = center(points, time)
    this.origin = span(points)
  }
  start (handlers: Handler[], touches: Finger[]) {
    if (!touches.length) return
    const first = !this.fingers.size
    for (const point of touches) this.fingers.set(point.identifier, point)
    if (first) {
      this.resetOrigin(touches[0].timestamp)
      this.candidates = new Set(handlers)
      for (const h of handlers) if (!tap(h) && h.kind !== 'scale') h.notify(this.event(h, 0, this.initial))
      if (handlers.some(h => h.kind === 'long-press')) {
        this.press = setTimeout(() => {
          for (const h of this.candidates) if (h.kind === 'long-press') this.begin(h)
        }, pressDelay)
      }
    } else {
      for (const h of this.active) {
        if (h.kind === 'scale') {
          h.notify(this.event(h, 3, this.last, this.fingers.size))
          this.active.delete(h)
        }
      }
      this.resetOrigin(touches[0].timestamp)
    }
    for (const h of this.candidates) {
      if (this.fingers.size > 1 && (tap(h) || h.kind === 'long-press')) this.cancel(h)
      if (this.fingers.size > 1 && h.kind === 'scale') this.begin(h)
      if (h.kind === 'force-press' && this.last.force >= 0.5 && !this.active.has(h)) this.begin(h)
    }
  }

  move (touches: Finger[]) {
    const changed: Pointer[] = []
    for (const finger of touches) {
      const previous = this.fingers.get(finger.identifier)
      if (!previous) continue
      changed.push(pointer(finger, previous))
      this.fingers.set(finger.identifier, finger)
    }
    if (!changed.length) return
    const p = center([...this.fingers.values()], changed[0].timeStamp, this.last)
    this.last = p
    const x = Math.abs(p.x - this.initial.x)
    const y = Math.abs(p.y - this.initial.y)
    for (const h of this.candidates) {
      if (h.kind !== 'force-press' && !changed.some(point => h.move(point))) continue
      if (this.active.has(h)) {
        h.notify(this.event(h, 2, p))
      } else if (h.kind === 'force-press') {
        if (p.force >= 0.5) this.begin(h)
      } else if (Math.hypot(x, y) >= slop) {
        if (tap(h) || h.kind === 'long-press' || (h.kind === 'horizontal-drag' && x < y) ||
            (h.kind === 'vertical-drag' && y < x)) this.cancel(h)
        else this.begin(h)
      }
    }
  }

  private flushTap (deliver: boolean) {
    const pending = this.pendingTap
    if (!pending) return
    this.pendingTap = undefined
    clearTimeout(pending.timer)
    if (deliver) pending.single?.notify(this.event(pending.single, 1, pending.first))
  }
  private finishTap () {
    const p = this.last
    if (p.time - this.initial.time > tapDelay || distance(this.initial, p) >= slop) return
    const candidates = [...this.candidates]
    const double = candidates.find(h => h.kind === 'double-tap')
    const previous = this.pendingTap
    if (previous && double === previous.double && p.time - previous.first.time <= tapDelay &&
        distance(previous.first, p) < 24 && double.accept()) {
      this.flushTap(false)
      double.notify(this.event(double, 1, p))
      return
    }
    this.flushTap(true)
    const single = candidates.find(h => h.kind === 'tap' && h.accept())
    if (double) {
      this.pendingTap = { first: p, single, double, timer: setTimeout(() => this.flushTap(true), tapDelay) }
    } else if (single) single.notify(this.event(single, 1, p))
  }

  end (touches: Finger[]) {
    const released = touches.filter(p => this.fingers.has(p.identifier))
    if (!released.length) return
    for (const point of released) this.fingers.set(point.identifier, point)
    const time = released[0].timestamp
    this.last = center([...this.fingers.values()], time, this.last)
    const remaining = this.fingers.size - released.length
    if (!remaining) this.finishTap()
    for (const h of this.candidates) {
      if (remaining && h.kind !== 'scale') continue
      if (this.active.delete(h)) h.notify(this.event(h, 3, this.last, remaining))
      else if (!tap(h) && h.kind !== 'scale') this.cancel(h)
    }
    for (const point of released) this.fingers.delete(point.identifier)
    if (remaining) {
      this.resetOrigin(time)
      for (const h of this.candidates) if (h.kind === 'scale') this.begin(h)
    } else this.reset(false)
  }
  reset (cancelled: boolean) {
    clearTimeout(this.press)
    if (cancelled) {
      for (const h of this.candidates) this.cancel(h)
      this.flushTap(false)
    }
    this.candidates.clear()
    this.active.clear()
    this.fingers.clear()
  }
  claimsResponder (handler: Handler) {
    // A scroll-view or swiper proxy observes its child's touches without taking
    // the responder away from the native scrolling implementation.
    return this.active.has(handler) && handler.nativeView !== 'scroll-view' && handler.nativeView !== 'swiper'
  }
  detach (h: Handler) {
    if (h === this.pendingTap?.double || h === this.pendingTap?.single) this.flushTap(false)
    this.candidates.delete(h)
    this.active.delete(h)
    if (!this.candidates.size) this.reset(false)
  }
}
