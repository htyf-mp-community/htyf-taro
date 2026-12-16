import type { SkCanvas, SkImage, SkPaint, SkPath } from '@shopify/react-native-skia'
import { CanvasPath, type Rule } from './path'
import { DrawingState, copyState, identity, inverse, nativeMatrix, Pattern, type Matrix } from './paint'
import { CanvasImage, CanvasNode, graphics, pixelInfo, checkSize } from './surface'

type Source = CanvasImage | CanvasNode | SkImage
type Pixels = { width: number, height: number, data: Uint8ClampedArray }
const rect = (x: number, y: number, w: number, h: number) =>
  graphics().Skia.XYWHRect(Math.min(x, x + w), Math.min(y, y + h), Math.abs(w), Math.abs(h))

function imageOf (value: Source) {
  if (value instanceof CanvasNode) return value.snapshot()
  const image = value instanceof CanvasImage ? value.image : value
  if (!image || image.__typename__ !== 'Image') throw new Error('image not loaded')
  return image
}

export class CanvasContext2D extends DrawingState {
  private path = new CanvasPath(undefined, () => this.matrix)
  private stack: DrawingState[] = []
  constructor (readonly canvas: CanvasNode) { super() }
  resetState () {
    Object.assign(this, new DrawingState())
    this.stack = []
    this.beginPath()
  }
  reset () {
    this.resetState()
    this.canvas.surface.getCanvas().clear(graphics().Skia.Color('transparent'))
    this.canvas.changed?.()
  }
  save () {
    // Path and bitmap are not part of the canvas drawing state.
    this.stack.push(copyState(this))
  }
  restore () { if (this.stack.length) Object.assign(this, this.stack.pop()) }
  resetTransform () { this.matrix = identity() }
  setTransform (a: number | { a: number, b: number, c: number, d: number, e: number, f: number } = 1,
    b = 0, c = 0, d = 1, e = 0, f = 0) {
    const m: Matrix = typeof a === 'object' ? [a.a, a.b, a.c, a.d, a.e, a.f] : [a, b, c, d, e, f]
    if (m.every(Number.isFinite)) this.matrix = m
  }
  getTransform () {
    const [a, b, c, d, e, f] = this.matrix
    return { a, b, c, d, e, f }
  }
  transform (a: number, b: number, c: number, d: number, e: number, f: number) {
    const [u, v, w, z, x, y] = this.matrix
    this.setTransform(u * a + w * b, v * a + z * b, u * c + w * d, v * c + z * d, u * e + w * f + x, v * e + z * f + y)
  }
  translate (x: number, y: number) { this.transform(1, 0, 0, 1, x, y) }
  scale (x: number, y: number) { this.transform(x, 0, 0, y, 0, 0) }
  rotate (angle: number) {
    const a = Math.cos(angle)
    const b = Math.sin(angle)
    this.transform(a, b, -b, a, 0, 0)
  }
  private draw (kind: 'fill' | 'stroke' | 'clear' | 'image', fn: (c: SkCanvas, p: SkPaint) => void) {
    const c = this.canvas.surface.getCanvas()
    const paint = this.paint(kind)
    c.save()
    try {
      for (const clip of this.clips) c.clipPath(clip, graphics().ClipOp.Intersect, true)
      c.concat(nativeMatrix(this.matrix))
      fn(c, paint)
    } finally {
      c.restore()
      paint.dispose()
    }
    this.canvas.changed?.()
  }
  fillRect (x: number, y: number, w: number, h: number) { this.draw('fill', (c, p) => c.drawRect(rect(x, y, w, h), p)) }
  strokeRect (x: number, y: number, w: number, h: number) { this.draw('stroke', (c, p) => c.drawRect(rect(x, y, w, h), p)) }
  clearRect (x: number, y: number, w: number, h: number) { this.draw('clear', (c, p) => c.drawRect(rect(x, y, w, h), p)) }
  beginPath () { this.path = new CanvasPath(undefined, () => this.matrix) }
  closePath () { this.path.closePath() }
  moveTo (...args: Parameters<CanvasPath['moveTo']>) { this.path.moveTo(...args) }
  lineTo (...args: Parameters<CanvasPath['lineTo']>) { this.path.lineTo(...args) }
  rect (...args: Parameters<CanvasPath['rect']>) { this.path.rect(...args) }
  arc (...args: Parameters<CanvasPath['arc']>) { this.path.arc(...args) }
  arcTo (...args: Parameters<CanvasPath['arcTo']>) { this.path.arcTo(...args) }
  ellipse (...args: Parameters<CanvasPath['ellipse']>) { this.path.ellipse(...args) }
  bezierCurveTo (...args: Parameters<CanvasPath['bezierCurveTo']>) { this.path.bezierCurveTo(...args) }
  quadraticCurveTo (...args: Parameters<CanvasPath['quadraticCurveTo']>) { this.path.quadraticCurveTo(...args) }
  private resolvePath (path?: CanvasPath | Rule, rule?: Rule): SkPath {
    if (path instanceof CanvasPath) return path.build(rule)
    const raw = this.path.build(path)
    const local = inverse(this.matrix)
    if (!local || local.every((n, i) => n === (i === 0 || i === 3 ? 1 : 0))) return raw
    return graphics().Skia.PathBuilder.MakeFromPath(raw).transform(nativeMatrix(local)).detach()
  }
  fill (path?: CanvasPath | Rule, rule?: Rule) {
    this.draw('fill', (c, p) => c.drawPath(this.resolvePath(path, rule), p))
  }
  stroke (path?: CanvasPath) { this.draw('stroke', (c, p) => c.drawPath(this.resolvePath(path), p)) }
  clip (path?: CanvasPath | Rule, rule?: Rule) {
    const shape = path instanceof CanvasPath
      ? graphics().Skia.PathBuilder.MakeFromPath(path.build(rule)).transform(nativeMatrix(this.matrix)).detach()
      : this.path.build(path)
    this.clips = this.clips.concat(shape)
  }
  isPointInPath (x: number, y: number, rule?: Rule) {
    return this.path.build(rule).contains(x, y)
  }
  private text (kind: 'fill' | 'stroke', str: string, x: number, y: number, maxWidth?: number) {
    if (maxWidth != null && maxWidth <= 0) return
    this.draw(kind, (c, p) => {
      const line = this.layoutText(str, p)
      try {
        const width = line.getMaxIntrinsicWidth()
        const ratio = maxWidth && width > maxWidth ? maxWidth / width : 1
        if (this.textAlign === 'center') x -= width * ratio / 2
        else if (this.textAlign === 'end' || this.textAlign === 'right') x -= width * ratio
        if (this.textBaseline === 'middle') y -= line.getHeight() / 2
        else if (this.textBaseline === 'bottom' || this.textBaseline === 'ideographic') y -= line.getHeight()
        else if (this.textBaseline !== 'top' && this.textBaseline !== 'hanging') y -= line.getLineMetrics()[0]?.baseline ?? 0
        c.translate(x, y)
        c.scale(ratio, 1)
        line.paint(c, 0, 0)
      } finally { line.dispose?.() }
    })
  }
  fillText (str: string, x: number, y: number, maxWidth?: number) { this.text('fill', str, x, y, maxWidth) }
  strokeText (str: string, x: number, y: number, maxWidth?: number) { this.text('stroke', str, x, y, maxWidth) }
  createPattern (value: Source | string, repeat?: string) {
    return new Pattern(typeof value === 'string' ? value : imageOf(value), repeat)
  }
  drawImage (source: Source, ...args: number[]) {
    const img = imageOf(source)
    const { FilterMode, MipmapMode } = graphics()
    if (![2, 4, 8].includes(args.length) || !args.every(Number.isFinite)) throw new Error('invalid drawImage arguments')
    const [sx, sy, sw, sh, dx, dy, dw = img.width(), dh = img.height()] = args.length === 8
      ? args : [0, 0, img.width(), img.height(), ...args]
    if (!sw || !sh || !dw || !dh) return
    this.draw('image', (c, p) => c.drawImageRectOptions(img, rect(sx, sy, sw, sh), rect(dx, dy, dw, dh),
      this.imageSmoothingEnabled ? FilterMode.Linear : FilterMode.Nearest, MipmapMode.None, p))
  }
  createImageData (w: number | Pixels, h?: number) {
    return typeof w === 'object' ? this.canvas.createImageData(w.width, w.height) : this.canvas.createImageData(w, h)
  }
  getImageData (x: number, y: number, w: number, h: number) {
    checkSize(w, h)
    if (![x, y].every(Number.isSafeInteger)) throw new Error('invalid coordinates')
    const result = this.canvas.createImageData(w, h)
    const left = Math.max(x, 0)
    const top = Math.max(y, 0)
    const width = Math.min(this.canvas.width, x + w) - left
    const height = Math.min(this.canvas.height, y + h) - top
    if (width <= 0 || height <= 0) return result
    const pixels = this.canvas.surface.getCanvas().readPixels(left, top, pixelInfo(width, height))
    if (!pixels) throw new Error('cannot read canvas pixels')
    for (let row = 0; row < height; row++) {
      result.data.set(pixels.subarray(row * width * 4, (row + 1) * width * 4), ((row + top - y) * w + left - x) * 4)
    }
    return result
  }
  putImageData (img: Pixels, x: number, y: number, sx = 0, sy = 0, sw = img.width, sh = img.height) {
    const { Skia, BlendMode, ClipOp } = graphics()
    const info = pixelInfo(img.width, img.height)
    if (!(img.data instanceof Uint8ClampedArray) || img.data.length !== img.width * img.height * 4 ||
        ![x, y, sx, sy, sw, sh].every(Number.isSafeInteger)) throw new Error('invalid ImageData')
    const bytes = Skia.Data.fromBytes(new Uint8Array(img.data))
    const image = Skia.Image.MakeImage(info, bytes, img.width * 4)
    bytes.dispose()
    if (!image) throw new Error('cannot create pixel image')
    // Pixel writes replace the destination even for transparent pixels, bypassing transforms and alpha.
    const c = this.canvas.surface.getCanvas()
    const p = Skia.Paint()
    p.setBlendMode(BlendMode.Src)
    c.save()
    try {
      c.clipRect(rect(x + sx, y + sy, sw, sh), ClipOp.Intersect, false)
      c.drawImage(image, x, y, p)
    } finally {
      c.restore()
      p.dispose()
      image.dispose()
    }
    this.canvas.changed?.()
  }
}
