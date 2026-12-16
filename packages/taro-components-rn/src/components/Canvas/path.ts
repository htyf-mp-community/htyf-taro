import type { SkPath } from '@shopify/react-native-skia'
import { graphics } from './surface'
import { identity, inverse, nativeMatrix, type Matrix } from './paint'

export type Rule = 'evenodd' | 'nonzero'
export class CanvasPath {
  private path = graphics().Skia.PathBuilder.Make()
  constructor (other?: CanvasPath | string, private transform?: () => Matrix) {
    if (other instanceof CanvasPath) this.addPath(other)
    else if (other) {
      const svg = graphics().Skia.Path.MakeFromSVGString(other)
      if (!svg) throw new Error('invalid SVG path')
      this.path.addPath(svg)
    }
  }
  // The current path locks each point to the transform active at construction.
  // A standalone Path2D instead gets the caller's transform when drawn.
  private point (x: number, y: number): [number, number] {
    if (!this.transform) return [x, y]
    const [a, b, c, d, e, f] = this.transform()
    return [a * x + c * y + e, b * x + d * y + f]
  }
  build (rule: Rule = 'nonzero'): SkPath {
    const { FillType } = graphics()
    this.path.setFillType(rule === 'evenodd' ? FillType.EvenOdd : FillType.Winding)
    return this.path.build()
  }
  addPath (other: CanvasPath, transform: Matrix = identity()) {
    this.path.addPath(other.build(), graphics().Skia.Matrix(nativeMatrix(transform)))
  }
  moveTo (x: number, y: number) { this.path.moveTo(...this.point(x, y)) }
  lineTo (x: number, y: number) {
    if (this.path.isEmpty()) this.moveTo(x, y)
    else this.path.lineTo(...this.point(x, y))
  }
  closePath () { this.path.close() }
  quadraticCurveTo (cx: number, cy: number, x: number, y: number) {
    if (this.path.isEmpty()) this.moveTo(cx, cy)
    this.path.quadTo(...this.point(cx, cy), ...this.point(x, y))
  }
  bezierCurveTo (x1: number, y1: number, x2: number, y2: number, x: number, y: number) {
    if (this.path.isEmpty()) this.moveTo(x1, y1)
    this.path.cubicTo(...this.point(x1, y1), ...this.point(x2, y2), ...this.point(x, y))
  }
  rect (x: number, y: number, w: number, h: number) {
    this.moveTo(x, y)
    this.lineTo(x + w, y)
    this.lineTo(x + w, y + h)
    this.lineTo(x, y + h)
    this.closePath()
  }
  arcTo (x1: number, y1: number, x2: number, y2: number, radius: number) {
    if (radius < 0) throw new RangeError('negative radius')
    if (this.path.isEmpty()) this.moveTo(x1, y1)
    else if (!this.transform) this.path.arcToTangent(x1, y1, x2, y2, radius)
    else {
      const matrix = this.transform()
      const local = inverse(matrix)
      if (!local) return
      this.path.transform(nativeMatrix(local)).arcToTangent(x1, y1, x2, y2, radius).transform(nativeMatrix(matrix))
    }
  }
  arc (x: number, y: number, radius: number, start: number, end: number, anticlockwise = false) {
    this.ellipse(x, y, radius, radius, 0, start, end, anticlockwise)
  }
  ellipse (x: number, y: number, rx: number, ry: number, rotation: number, start: number, end: number, anticlockwise = false) {
    if (rx < 0 || ry < 0) throw new RangeError('negative radius')
    if (![x, y, rx, ry, rotation, start, end].every(Number.isFinite)) return
    const tau = 2 * Math.PI
    const direction = anticlockwise ? -1 : 1
    const span = (end - start) * direction
    const sweep = direction * (span >= tau ? tau : ((span % tau + tau) % tau))
    // Approximate each quadrant separately. This also covers closed 360-degree arcs.
    const count = Math.ceil(Math.abs(sweep) / (Math.PI / 2))
    const cos = Math.cos(rotation)
    const sin = Math.sin(rotation)
    const at = (t: number, tangent = 0): [number, number] => {
      const a = rx * (Math.cos(t) - tangent * Math.sin(t))
      const b = ry * (Math.sin(t) + tangent * Math.cos(t))
      return [x + cos * a - sin * b, y + sin * a + cos * b]
    }
    this.lineTo(...at(start))
    for (let i = 0; i < count; i++) {
      const a = start + sweep * i / count
      const b = start + sweep * (i + 1) / count
      const k = 4 / 3 * Math.tan((b - a) / 4)
      this.bezierCurveTo(...at(a, k), ...at(b, -k), ...at(b))
    }
  }
}
