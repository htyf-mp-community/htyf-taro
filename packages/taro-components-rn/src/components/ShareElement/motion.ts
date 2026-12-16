import { Easing } from 'react-native'
import { easing } from '../hooks/animation'

export type Rect = { left: number, top: number, width: number, height: number, right: number, bottom: number }
export type Frame = { progress: number, direction: 0 | 1, begin: Rect, end: Rect, current: Rect }
export type MotionProps = {
  duration?: number
  easingFunction?: string
  transitionOnGesture?: boolean
  shuttleOnPush?: 'from' | 'to'
  shuttleOnPop?: 'from' | 'to'
  rectTweenType?: string
  onFrameWorklet?: string | ((frame: Frame) => Rect | void)
}

export function rect (left: number, top: number, width: number, height: number): Rect {
  return { left, top, width, height, right: left + width, bottom: top + height }
}

export function valid (r?: Partial<Rect> | null): r is Rect {
  return !!r && [r.left, r.top, r.width, r.height].every(Number.isFinite) && r.width! > 0 && r.height! > 0
}

function curve (name: string) {
  const bezier = /^cubic-bezier\(([^)]+)\)$/.exec(name)?.[1].split(',').map(Number)
  if (bezier?.length === 4 && bezier.every(Number.isFinite) &&
    [bezier[0], bezier[2]].every(n => n >= 0 && n <= 1)) {
    return Easing.bezier(bezier[0], bezier[1], bezier[2], bezier[3])
  }
  const effect = /^(elastic|bounce)(In|Out|InOut)$/.exec(name)
  if (!effect) return easing(name)
  const out = effect[1] === 'bounce' ? Easing.bounce : Easing.elastic(1)
  if (effect[2] === 'Out') return out
  return effect[2] === 'In' ? Easing.out(out) : Easing.inOut(Easing.out(out))
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t

// A circular arc tangent to the longer axis at one endpoint. For almost
// collinear points avoid a large radius and just interpolate along the line.
function arc (x: number, y: number, u: number, v: number) {
  const dx = u - x, dy = v - y
  if (Math.min(Math.abs(dx), Math.abs(dy)) <= 2) return (t: number) => [mix(x, u, t), mix(y, v, t)]
  const vertical = Math.abs(dy) > Math.abs(dx)
  const diameter = (dx * dx + dy * dy) / (vertical ? dx : dy)
  const cx = vertical ? x + diameter / 2 : u
  const cy = vertical ? y : v - diameter / 2
  const radius = Math.abs(diameter / 2)
  const a = Math.atan2(y - cy, x - cx)
  const angle = Math.atan2(v - cy, u - cx) - a
  const sweep = Math.atan2(Math.sin(angle), Math.cos(angle))
  return (t: number) => [cx + radius * Math.cos(a + sweep * t), cy + radius * Math.sin(a + sweep * t)]
}

export function flightPath (begin: Rect, end: Rect, options: MotionProps) {
  const type = options.rectTweenType ?? 'materialRectArc'
  const timing = curve(options.easingFunction ?? 'ease-out')
  const spatial = curve(type)
  const center = type === 'materialRectCenterArc' && arc(
    begin.left + begin.width / 2, begin.top + begin.height / 2, end.left + end.width / 2, end.top + end.height / 2)
  const descending = (begin.left - end.left) * (begin.top - end.top) >= 0
  const start = type === 'materialRectArc' && arc(begin.left, descending ? begin.top : begin.bottom,
    end.left, descending ? end.top : end.bottom)
  const finish = start && arc(begin.right, descending ? begin.bottom : begin.top,
    end.right, descending ? end.bottom : end.top)
  return (progress: number) => {
    if (progress <= 0) return begin
    if (progress >= 1) return end
    const t = timing(progress)
    if (start && finish) {
      const [x, y] = start(t), [u, v] = finish(t)
      return rect(Math.min(x, u), Math.min(y, v), Math.abs(u - x), Math.abs(v - y))
    }
    const p = center ? t : spatial(t)
    const w = Math.max(0, mix(begin.width, end.width, p)), h = Math.max(0, mix(begin.height, end.height, p))
    if (!center) return rect(mix(begin.left, end.left, p), mix(begin.top, end.top, p), w, h)
    const [x, y] = center(p)
    return rect(x - w / 2, y - h / 2, w, h)
  }
}
