import type { SkImage } from '@shopify/react-native-skia'
import { CanvasNode, canvasFiles, graphics, type CanvasFiles } from './surface'

export const cropScales = ['1:1', '3:4', '4:3', '4:5', '5:4', '9:16', '16:9'] as const
export type Ratio = typeof cropScales[number]
export type Point = { x: number, y: number }
export type Stroke = { color: string, width: number, points: Point[] }
export type Edit = {
  ratio?: Ratio, turn: number, mirror: boolean, zoom: number, center: Point, strokes: Stroke[]
}
type Size = { width: number, height: number }
type Matrix = [number, number, number, number, number, number]
export function original (ratio?: Ratio): Edit {
  return { ratio, turn: 0, mirror: false, zoom: 1, center: { x: 0.5, y: 0.5 }, strokes: [] }
}
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(n, max))

// One integer source-pixel rectangle drives the viewport, inverse touch
// mapping and full-resolution output. Never scale up a small input.
export function cropBox (source: Size, edit: Edit) {
  const { width: w, height: h } = source
  const { ratio, turn, mirror, center, zoom } = edit
  const transforms: Matrix[] = [[1, 0, 0, 1, 0, 0], [0, 1, -1, 0, h, 0],
    [-1, 0, 0, -1, w, h], [0, -1, 1, 0, 0, w]]
  const [a, b, c, d, tx, ty] = transforms[turn]
  const fullWidth = turn % 2 ? h : w, fullHeight = turn % 2 ? w : h
  let width = Math.max(1, Math.round(fullWidth / zoom))
  let height = Math.max(1, Math.round(fullHeight / zoom))
  if (ratio) {
    const [rx, ry] = ratio.split(':').map(Number)
    const units = Math.floor(Math.min(fullWidth / rx, fullHeight / ry))
    if (units < 1) throw new Error('image too small for cropScale')
    const n = Math.max(1, Math.round(units / zoom))
    width = rx * n
    height = ry * n
  }
  const x = clamp(Math.round(center.x * fullWidth - width / 2), 0, fullWidth - width)
  const y = clamp(Math.round(center.y * fullHeight - height / 2), 0, fullHeight - height)
  const matrix: Matrix = mirror ? [-a, b, -c, d, fullWidth - tx - x, ty - y] : [a, b, c, d, tx - x, ty - y]
  return { width, height, x, y, fullWidth, fullHeight, matrix }
}

export function sourcePoint (box: ReturnType<typeof cropBox>, point: Point): Point {
  const [a, b, c, d, e, f] = box.matrix
  const x = point.x - e, y = point.y - f
  // Quarter rotations and reflections are orthogonal.
  return { x: a * x + b * y, y: c * x + d * y }
}

// Anchor pinch zoom at the initial finger midpoint, then apply its translation.
export function movePhoto (source: Size, initial: Edit, start: Point, end: Point, factor: number) {
  const box = cropBox(source, initial)
  const zoom = clamp(initial.zoom * factor, 1, 12)
  const next = cropBox(source, { ...initial, zoom })
  function align (offset: number, before: number, after: number, full: number, from: number, to: number) {
    const left = clamp(offset + before * from - after * to, 0, full - after)
    return (left + after / 2) / full
  }
  const center = {
    x: align(box.x, box.width, next.width, box.fullWidth, start.x, end.x),
    y: align(box.y, box.height, next.height, box.fullHeight, start.y, end.y)
  }
  return { ...initial, zoom, center }
}

export function paintPhoto (node: CanvasNode, image: SkImage, edit: Edit) {
  const box = cropBox({ width: image.width(), height: image.height() }, edit)
  const ctx = node.getContext('2d')!
  ctx.reset()
  ctx.scale(node.width / box.width, node.height / box.height)
  ctx.transform(...box.matrix)
  ctx.drawImage(image, 0, 0)
  ctx.lineCap = ctx.lineJoin = 'round'
  for (const { color, points, width } of edit.strokes) {
    if (!points.length) continue
    ctx.beginPath()
    if (points.length === 1) {
      ctx.fillStyle = color
      ctx.arc(points[0].x, points[0].y, width / 2, 0, 2 * Math.PI)
      ctx.fill()
    } else {
      ctx.strokeStyle = color
      ctx.lineWidth = width
      ctx.moveTo(points[0].x, points[0].y)
      for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y)
      ctx.stroke()
    }
  }
}

export async function openPhoto (src: string, ratio?: Ratio, files: CanvasFiles = canvasFiles()) {
  if (ratio !== undefined && !cropScales.includes(ratio)) throw new Error('invalid cropScale')
  if (typeof src !== 'string' || !/^(?:(?:wxfile|file|content):\/\/|data:image\/(?:png|jpeg|jpg|webp|gif);base64,)/i.test(src)) {
    throw new Error('expected local image')
  }
  const loader = new CanvasNode(1, 1, files)
  const image = await loader.load(src).finally(() => loader.release())
  const size = { width: image.width(), height: image.height() }
  let closed = false
  function release () {
    if (!closed) image.dispose()
    closed = true
  }
  try { cropBox(size, original(ratio)) } catch (error) { release(); throw error }
  return {
    size, ratio, release,
    render (target: Size, edit: Edit) {
      if (closed || files.closed?.()) throw new Error('image editor released')
      const node = new CanvasNode(target.width, target.height, files)
      try {
        paintPhoto(node, image, edit)
        return node.snapshot()
      } finally { node.release() }
    },
    save (edit: Edit) {
      if (closed || files.closed?.()) throw new Error('image editor released')
      const { width, height } = cropBox(size, edit)
      const node = new CanvasNode(width, height, files)
      try {
        paintPhoto(node, image, edit)
        const frame = node.snapshot()
        try {
          const bytes = frame.encodeToBytes(graphics().ImageFormat.PNG)
          if (!bytes.length) throw new Error('image export failed')
          return { tempFilePath: files.save(bytes, 'png') }
        } finally { frame.dispose() }
      } finally { node.release() }
    }
  }
}
export type Photo = Awaited<ReturnType<typeof openPhoto>>
