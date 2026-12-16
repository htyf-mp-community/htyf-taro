export interface ScrollPort {
  motion?: NestedMotion
  drag?(active: boolean, velocity?: number): void
  top(): number
  limit(): number
  move(top: number): void
}

type Axis = { port: ScrollPort, offset: number }

function axis (port: ScrollPort): Axis {
  return { port, offset: Math.max(0, port.top()) }
}

function consume (target: Axis | undefined, distance: number) {
  if (!target || !distance) return distance
  const limit = target.port.limit()
  if (limit <= 0) return distance
  // A fully collapsed header can differ from its native limit by a fraction
  // of a point after pixel rounding. Do not start a second header gesture.
  const from = limit - target.offset < 0.1 ? limit : target.offset
  const next = Math.max(0, Math.min(limit, from + distance))
  if (next !== from) target.port.move(next)
  target.offset = next
  return distance - (next - from)
}

// Native scroll notifications may arrive several frames after scrollTo. While
// dragging, keep the commanded offsets and use native measurements for bounds.
export function createNestedMotion (parent: ScrollPort) {
  let child: ScrollPort | undefined
  let independent = false
  let outer: Axis | undefined
  let inner: Axis | undefined
  let frame: number | undefined
  let lastMove = 0
  let previous = 0
  let dragging = false

  function endDrag (speed = 0) {
    if (!dragging) return
    dragging = false
    outer?.port.drag?.(false, speed)
    inner?.port.drag?.(false, speed)
  }

  function cancel () {
    endDrag()
    if (frame !== undefined) cancelAnimationFrame(frame)
    frame = undefined
    child = undefined
    independent = false
    outer = inner = undefined
    previous = lastMove = 0
  }

  function advance (distance: number) {
    const left = distance > 0
      ? consume(inner, consume(outer, distance))
      : consume(outer, consume(inner, distance))
    return Math.abs(left) < 0.01
  }

  function release (velocity: number) {
    endDrag(Number.isFinite(velocity) ? -velocity : 0)
    if (!outer || !Number.isFinite(velocity) || Date.now() - lastMove > 80 || Math.abs(velocity) < 0.08) {
      cancel()
      return
    }
    // PanResponder reports points per millisecond. Integrate exponential decay
    // by elapsed time so the handoff does not depend on screen refresh rate.
    let speed = Math.max(-4, Math.min(4, -velocity))
    let time = Date.now()
    const tick = () => {
      if (!outer) return
      const now = Date.now()
      const decay = Math.exp(-Math.max(1, now - time) / 260)
      time = now
      const distance = speed * 260 * (1 - decay)
      speed *= decay
      if (Math.abs(speed) < 0.025 || !advance(distance)) cancel()
      else frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
  }

  return {
    cancel,
    touch (port: ScrollPort, linked = true) { child = port; independent = !linked },
    detach (port: ScrollPort) { if (port === child || port === parent) cancel() },
    canMove () { return !independent && (parent.limit() > 0 || (child?.limit() ?? 0) > 0) },
    grant () {
      outer = axis(parent)
      inner = child && axis(child)
      dragging = true
      parent.drag?.(true)
      child?.drag?.(true)
      previous = 0
    },
    move (dy: number) {
      if (!outer || !Number.isFinite(dy) || dy === previous) return
      lastMove = Date.now()
      advance(previous - dy)
      previous = dy
    },
    release
  }
}

export type NestedMotion = ReturnType<typeof createNestedMotion>
