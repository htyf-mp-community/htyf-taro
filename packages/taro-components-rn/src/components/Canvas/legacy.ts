import { CanvasContext2D } from './context'
import { Pattern, DrawingState, copyState } from './paint'
import { CanvasNode, graphics } from './surface'

// The legacy API records commands. Only draw() submits them, in order, including
// image decodes. The 2D node API, in contrast, applies each command immediately.
const commands = [
  'arc', 'arcTo', 'beginPath', 'bezierCurveTo', 'clearRect', 'clip', 'closePath',
  'drawImage', 'fill', 'fillRect', 'fillText', 'lineTo', 'moveTo', 'quadraticCurveTo',
  'rect', 'reset', 'restore', 'rotate', 'save', 'scale', 'setFillStyle', 'setFontSize',
  'setGlobalAlpha', 'setLineCap', 'setLineDash', 'setLineJoin', 'setLineWidth',
  'setMiterLimit', 'setShadow', 'setStrokeStyle', 'setTextAlign', 'setTextBaseline',
  'setTransform', 'stroke', 'strokeRect', 'strokeText', 'transform', 'translate'
] as const
const attributes = [
  'fillStyle', 'strokeStyle', 'lineWidth', 'lineCap', 'lineJoin', 'miterLimit',
  'lineDashOffset', 'font', 'globalAlpha', 'globalCompositeOperation', 'textBaseline', 'textAlign',
  'shadowOffsetX', 'shadowOffsetY', 'shadowBlur', 'shadowColor'
] as const

export function bufferedContext (canvas: CanvasNode) {
  const context = new CanvasContext2D(canvas)
  const values = new DrawingState()
  const saved: DrawingState[] = []
  let queue: Array<() => void> = []
  let sources = new Map<string, { image?: Awaited<ReturnType<CanvasNode['load']>> }>()
  const source = (key: string) => {
    if (!sources.has(key)) sources.set(key, {})
    return sources.get(key)!
  }
  const pattern = (value: unknown) => {
    if (value instanceof Pattern && typeof value.source === 'string') {
      const ref = source(value.source)
      queue.push(() => { value.image = ref.image })
    }
  }
  const api = {
    createLinearGradient: values.createLinearGradient.bind(values),
    createCircularGradient: values.createCircularGradient.bind(values),
    createPattern: (path: string, repeat?: string) => new Pattern(path, repeat),
    measureText: (text: string) => values.measureText(text),
    draw (reserve = false, callback?: () => void) {
      const ops = queue
      const assets = sources
      queue = []
      sources = new Map()
      canvas.enqueue(async () => {
        await Promise.all([...assets].map(async ([key, target]) => { target.image = await canvas.load(key) }))
        return () => {
          if (!reserve) canvas.surface.getCanvas().clear(graphics().Skia.Color('transparent'))
          for (const op of ops) op()
        }
      }, callback)
    }
  }
  for (const key of attributes) {
    Object.defineProperty(api, key, {
      enumerable: true,
      get: () => values[key],
      set: value => {
        Reflect.set(values, key, value)
        pattern(value)
        queue.push(() => { Reflect.set(context, key, value) })
      }
    })
  }
  for (const key of commands) {
    Object.assign(api, { [key]: (...args: unknown[]) => {
      if (key === 'drawImage' && typeof args[0] === 'string') {
        const ref = source(args[0])
        queue.push(() => context.drawImage(ref.image!, ...args.slice(1) as number[]))
        return
      }
      if (key === 'setLineDash' && Array.isArray(args[0])) args[0] = args[0].slice()
      if (key === 'setFillStyle' || key === 'setStrokeStyle') pattern(args[0])
      if (key === 'save') saved.push(copyState(values))
      else if (key === 'restore' && saved.length) Object.assign(values, saved.pop())
      else if (key === 'reset') {
        saved.length = 0
        Object.assign(values, new DrawingState())
      } else if (key in values) Reflect.apply(Reflect.get(values, key), values, args)
      queue.push(() => { Reflect.apply(context[key], context, args) })
    } })
  }
  return api as typeof api & Pick<CanvasContext2D, typeof commands[number] | typeof attributes[number]>
}
