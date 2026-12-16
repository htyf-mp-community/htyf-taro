import { Dimensions, Easing, processColor } from 'react-native'

type Values = Record<string, number | string>
type Operation = { type: string, args: (string | number | null)[] }
export type Step = {
  animates: Operation[]
  option: { duration: number, timingFunction: string, delay: number, transformOrigin: string }
}
export type Frame = { values: Values, transforms: Map<string, number[]> }

const ease = {
  linear: Easing.linear,
  ease: Easing.bezier(0.25, 0.1, 0.25, 1),
  'ease-in': Easing.bezier(0.42, 0, 1, 1),
  'ease-out': Easing.bezier(0, 0, 0.58, 1),
  'ease-in-out': Easing.bezier(0.42, 0, 0.58, 1),
  'step-start': () => 1,
  'step-end': (t: number) => t < 1 ? 0 : 1
}
const layout = new Set(['width', 'height', 'top', 'bottom', 'left', 'right'])
const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
const defaults: Record<string, number[]> = {
  scale: [1, 1], scale3d: [1, 1, 1], scaleX: [1], scaleY: [1], scaleZ: [1],
  translate: [0, 0], translate3d: [0, 0, 0], translateX: [0], translateY: [0], translateZ: [0],
  rotate: [0], rotate3d: [0, 0, 0, 0], rotateX: [0], rotateY: [0], rotateZ: [0],
  skew: [0, 0], skewX: [0], skewY: [0],
  matrix: [1, 0, 0, 1, 0, 0], matrix3d: identity
}

function length (value: string | number | null) {
  if (typeof value === 'number') return value
  const match = value?.trim().match(/^(-?(?:\d+\.?\d*|\.\d+))(px|rpx|%)?$/)
  if (!match) return
  const n = Number(match[1])
  if (match[2] === '%') return n + '%'
  return match[2] === 'rpx' ? n * Dimensions.get('window').width / 750 : n
}

function transform (type: string, args: number[]): Record<string, string | number | number[]>[] {
  const [x, y, z, angle] = args
  switch (type) {
    case 'rotate':
    case 'rotateX':
    case 'rotateY':
    case 'rotateZ':
    case 'skewX':
    case 'skewY': return [{ [type]: x + 'deg' }]
    case 'translate': return [{ translateX: x }, { translateY: y }]
    case 'scale': return [{ scaleX: x }, { scaleY: y }]
    case 'skew': return [{ skewX: x + 'deg' }, { skewY: y + 'deg' }]
    case 'matrix': return [{ matrix: [x, y, 0, 0, z, angle, 0, 0, 0, 0, 1, 0, args[4], args[5], 0, 1] }]
    case 'matrix3d': return [{ matrix: args }]
    case 'translateZ':
    case 'translate3d': {
      const matrix = identity.slice()
      matrix.splice(12, 3, ...(type === 'translateZ' ? [0, 0, x] : args))
      return [{ matrix }]
    }
    case 'scaleZ':
    case 'scale3d': {
      const matrix = identity.slice()
      const scale = type === 'scaleZ' ? [1, 1, x] : args
      scale.forEach((n, i) => { matrix[i * 5] = n })
      return [{ matrix }]
    }
    case 'rotate3d': {
      const size = Math.hypot(x, y, z)
      if (size === 0) return [{ matrix: identity }]
      const a = x / size
      const b = y / size
      const c = z / size
      const cos = Math.cos(angle * Math.PI / 180)
      const sin = Math.sin(angle * Math.PI / 180)
      const d = 1 - cos
      return [{ matrix: [
        cos + a * a * d, b * a * d + c * sin, c * a * d - b * sin, 0,
        a * b * d - c * sin, cos + b * b * d, c * b * d + a * sin, 0,
        a * c * d + b * sin, b * c * d - a * sin, cos + c * c * d, 0,
        0, 0, 0, 1
      ] }]
    }
    default: return [{ [type]: x }]
  }
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t

export function easing (name: string) {
  return Object.prototype.hasOwnProperty.call(ease, name) ? ease[name as keyof typeof ease] : ease.linear
}

function color (from: string, to: string) {
  const a = processColor(from)
  const b = processColor(to)
  if (typeof a !== 'number' || typeof b !== 'number') return
  return (t: number) => {
    if (t === 1) return to
    const channel = (shift: number) => mix((a >>> shift) & 255, (b >>> shift) & 255, t)
    return 'rgba(' + [16, 8, 0].map(n => Math.round(channel(n))).join(',') + ',' + channel(24) / 255 + ')'
  }
}

// Precompute interpolation once per step. Unspecified properties keep their last
// rendered value, including when a second export interrupts an active animation.
export function prepareStep (step: Step, base: Values, start: Frame) {
  const timing = easing(step.option.timingFunction)
  const changes: ((frame: Frame, t: number) => void)[] = []
  for (const { type, args } of step.animates) {
    const initial = start.values[type] ?? base[type]
    if (type === 'backgroundColor') {
      const change = color(String(initial ?? 'transparent'), String(args[0]))
      if (change) changes.push(({ values }, t) => { values[type] = change(t) })
    } else if (type === 'opacity' || layout.has(type)) {
      const to = length(args[0])
      if (to == null || (type === 'opacity' && typeof to !== 'number')) continue
      const from = length(initial ?? (type === 'opacity' ? 1 : null))
      changes.push(({ values }, t) => {
        if (typeof from === 'number' && typeof to === 'number') values[type] = mix(from, to, t)
        else if (typeof from === 'string' && typeof to === 'string') values[type] = mix(parseFloat(from), parseFloat(to), t) + '%'
        else if (t === 1) values[type] = to
      })
    } else if (Object.prototype.hasOwnProperty.call(defaults, type)) {
      const to = defaults[type].map((value, i) => Number(args[i] ?? (type === 'scale' ? args[0] : value)))
      if (!to.every(Number.isFinite)) continue
      const from = start.transforms.get(type) ?? (type === 'rotate3d' ? [...to.slice(0, 3), 0] : defaults[type])
      changes.push(({ transforms }, t) => { transforms.set(type, to.map((end, i) => mix(from[i], end, t))) })
    }
  }
  return (progress: number) => {
    const t = timing(progress)
    const frame = { values: { ...start.values }, transforms: new Map(start.transforms) }
    for (const change of changes) change(frame, t)
    const style = { ...frame.values }
    if (frame.transforms.size) {
      Object.assign(style, {
        transformOrigin: step.option.transformOrigin,
        transform: [...frame.transforms].flatMap(([type, args]) => transform(type, args))
      })
    }
    return { frame, style }
  }
}
