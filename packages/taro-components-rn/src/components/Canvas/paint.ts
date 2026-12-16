import type { SkImage, SkPaint, SkPath } from '@shopify/react-native-skia'
import { graphics } from './surface'

export type Matrix = [number, number, number, number, number, number]
export const identity = (): Matrix => [1, 0, 0, 1, 0, 0]
export const nativeMatrix = ([a, b, c, d, e, f]: Matrix) => [a, c, e, b, d, f, 0, 0, 1]
export function inverse ([a, b, c, d, e, f]: Matrix): Matrix | undefined {
  const det = a * d - b * c
  if (!det) return
  return [d / det, -b / det, -c / det, a / det, (c * f - d * e) / det, (b * e - a * f) / det]
}

export class Gradient {
  private stops: Array<{ offset: number, color: string }> = []
  constructor (private args: number[]) {}
  addColorStop (offset: number, color: string) {
    if (!Number.isFinite(offset) || offset < 0 || offset > 1) throw new RangeError('invalid gradient stop')
    this.stops.push({ offset, color })
    this.stops.sort((a, b) => a.offset - b.offset)
  }
  apply (paint: SkPaint) {
    const { Skia, TileMode } = graphics()
    const colors = this.stops.map(stop => Skia.Color(stop.color))
    if (colors.length < 2) return paint.setColor(colors[0] ?? Skia.Color('transparent'))
    const offsets = this.stops.map(stop => stop.offset)
    const [x, y, r, a, b, s] = this.args
    const shader = this.args.length === 4
      ? Skia.Shader.MakeLinearGradient(Skia.Point(x, y), Skia.Point(r, a), colors, offsets, TileMode.Clamp)
      : Skia.Shader.MakeTwoPointConicalGradient(Skia.Point(x, y), r, Skia.Point(a, b), s, colors, offsets, TileMode.Clamp)
    paint.setShader(shader)
  }
}

export class Pattern {
  image?: SkImage
  constructor (readonly source: string | SkImage, readonly repeat = 'repeat') {
    if (typeof source !== 'string') this.image = source
  }
  apply (paint: SkPaint) {
    const { FilterMode, MipmapMode, TileMode } = graphics()
    if (!this.image) throw new Error('pattern image not ready')
    const mode = (axis: string) => this.repeat === 'repeat' || this.repeat === 'repeat-' + axis ? TileMode.Repeat : TileMode.Decal
    paint.setShader(this.image.makeShaderOptions(mode('x'), mode('y'), FilterMode.Linear, MipmapMode.None))
  }
}

export type Style = string | Gradient | Pattern
export function copyState (state: DrawingState) {
  const copy = new DrawingState()
  for (const key of Object.keys(copy)) Reflect.set(copy, key, Reflect.get(state, key))
  return copy
}
export class DrawingState {
  fillStyle: Style = '#000000'
  strokeStyle: Style = '#000000'
  lineWidth = 1
  lineCap = 'butt'
  lineJoin = 'miter'
  miterLimit = 10
  lineDashOffset = 0
  globalAlpha = 1
  globalCompositeOperation = 'source-over'
  shadowBlur = 0
  shadowOffsetX = 0
  shadowOffsetY = 0
  shadowColor = 'transparent'
  font = '10px sans-serif'
  textAlign = 'start'
  textBaseline = 'alphabetic'
  imageSmoothingEnabled = true
  protected dash: number[] = []
  protected matrix = identity()
  protected clips: SkPath[] = []

  setFillStyle (value: Style) { this.fillStyle = value }
  setStrokeStyle (value: Style) { this.strokeStyle = value }
  setLineWidth (value: number) { this.lineWidth = value }
  setLineCap (value: string) { this.lineCap = value }
  setLineJoin (value: string) { this.lineJoin = value }
  setMiterLimit (value: number) { this.miterLimit = value }
  setLineDash (values: number[], offset?: number) {
    if (!values.every(n => Number.isFinite(n) && n >= 0)) return
    this.dash = values.length % 2 ? values.concat(values) : values.slice()
    if (offset != null) this.lineDashOffset = offset
  }
  getLineDash () { return this.dash.slice() }
  setGlobalAlpha (value: number) { this.globalAlpha = value }
  setShadow (x: number, y: number, blur: number, color: string) {
    this.shadowOffsetX = x
    this.shadowOffsetY = y
    this.shadowBlur = blur
    this.shadowColor = color
  }
  setTextAlign (value: string) { this.textAlign = value }
  setTextBaseline (value: string) { this.textBaseline = value }
  setFontSize (value: number) { this.font = value + 'px sans-serif' }
  protected layoutText (text: string, paint?: SkPaint) {
    // Skia.Font() can have no default typeface on mobile. Paragraph uses the
    // native font manager and shapes mixed CJK and Latin text before measuring.
    const { Skia, FontSlant, FontWeight } = graphics()
    const css = /([\d.]+)px(?:\s*\/\s*[^ ]+)?\s*(.*)/.exec(this.font)
    const families = (css?.[2] ?? '').split(',').map(f => f.trim().replace(/^["']|["']$/g, '')).filter(Boolean)
    const builder = Skia.ParagraphBuilder.Make({ maxLines: 1 })
    try {
      const style = {
        fontFamilies: families.length ? families : ['sans-serif'],
        fontSize: Number(css?.[1]) || 10,
        fontStyle: {
          weight: /bold|[6-9]00/.test(this.font) ? FontWeight.Bold : FontWeight.Normal,
          slant: /italic|oblique/.test(this.font) ? FontSlant.Italic : FontSlant.Upright
        }
      }
      if (paint) builder.pushStyle(style, paint)
      else builder.pushStyle(style)
      builder.addText(String(text).replace(/[\n\r\t]/g, ' '))
      const line = builder.build()
      line.layout(1000000)
      return line
    } finally {
      // The native ParagraphBuilder may be a plain JSI object without dispose().
      builder.dispose?.()
    }
  }
  measureText (text: string) {
    const line = this.layoutText(text)
    try { return { width: line.getMaxIntrinsicWidth() } } finally { line.dispose?.() }
  }
  createLinearGradient (x: number, y: number, x1: number, y1: number) { return new Gradient([x, y, x1, y1]) }
  createCircularGradient (x: number, y: number, radius: number) { return this.createRadialGradient(x, y, 0, x, y, radius) }
  createRadialGradient (x: number, y: number, r: number, x1: number, y1: number, r1: number) {
    if (r < 0 || r1 < 0) throw new RangeError('negative gradient radius')
    return new Gradient([x, y, r, x1, y1, r1])
  }
  protected paint (kind: 'clear' | 'stroke' | 'fill' | 'image') {
    const { Skia, BlendMode: B, PaintStyle, StrokeCap, StrokeJoin } = graphics()
    const paint = Skia.Paint()
    if (kind === 'clear') {
      paint.setBlendMode(B.Clear)
      return paint
    }
    paint.setAntiAlias(true)
    if (kind !== 'image') {
      const style = kind === 'stroke' ? this.strokeStyle : this.fillStyle
      if (typeof style === 'string') paint.setColor(Skia.Color(style))
      else style.apply(paint)
    }
    if (kind === 'stroke') {
      paint.setStyle(PaintStyle.Stroke)
      paint.setStrokeWidth(this.lineWidth)
      paint.setStrokeCap(this.lineCap === 'round' ? StrokeCap.Round : this.lineCap === 'square' ? StrokeCap.Square : StrokeCap.Butt)
      paint.setStrokeJoin(this.lineJoin === 'round' ? StrokeJoin.Round : this.lineJoin === 'bevel' ? StrokeJoin.Bevel : StrokeJoin.Miter)
      paint.setStrokeMiter(this.miterLimit)
      if (this.dash.some(Boolean)) paint.setPathEffect(Skia.PathEffect.MakeDash(this.dash, this.lineDashOffset))
    }
    const blend = {
      copy: B.Src, 'source-over': B.SrcOver, 'destination-over': B.DstOver, 'source-atop': B.SrcATop,
      'source-in': B.SrcIn, 'source-out': B.SrcOut, 'destination-in': B.DstIn, 'destination-out': B.DstOut,
      'destination-atop': B.DstATop, xor: B.Xor, lighter: B.Plus, multiply: B.Multiply, screen: B.Screen,
      overlay: B.Overlay, darken: B.Darken, lighten: B.Lighten, 'color-dodge': B.ColorDodge,
      'color-burn': B.ColorBurn, 'hard-light': B.HardLight, 'soft-light': B.SoftLight, difference: B.Difference,
      exclusion: B.Exclusion, hue: B.Hue, saturation: B.Saturation, color: B.Color, luminosity: B.Luminosity
    }
    if (Object.prototype.hasOwnProperty.call(blend, this.globalCompositeOperation)) {
      paint.setBlendMode(blend[this.globalCompositeOperation as keyof typeof blend])
    }
    if (this.globalAlpha >= 0 && this.globalAlpha <= 1) paint.setAlphaf(paint.getAlphaf() * this.globalAlpha)
    if (this.shadowColor !== 'transparent' && (this.shadowBlur || this.shadowOffsetX || this.shadowOffsetY)) {
      const sigma = Math.max(0, this.shadowBlur / 2)
      paint.setImageFilter(Skia.ImageFilter.MakeDropShadow(this.shadowOffsetX, this.shadowOffsetY, sigma, sigma, Skia.Color(this.shadowColor), null))
    }
    return paint
  }
}
