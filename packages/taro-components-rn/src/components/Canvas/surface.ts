import type { SkImage, SkSurface } from '@shopify/react-native-skia'
import { CanvasContext2D } from './context'
import { CanvasPath } from './path'

// Lazy loading keeps importing unrelated components from installing a native renderer.
export const graphics = () => require('@shopify/react-native-skia') as typeof import('@shopify/react-native-skia')

export type CanvasFiles = {
  closed?: () => boolean
  readBase64?: (path: string) => string
  read: (path: string) => Promise<Uint8Array>
  save: (data: Uint8Array, type: 'png' | 'jpg' | 'rgba') => string
}
// Metro may defer the Taro entry until after a component has mounted. Bind
// early nodes to this installation only, never to the next app instance.
type Installation = { create?: () => CanvasFiles, released?: boolean }
let installation: Installation = {}
export function installCanvasFiles (create: () => CanvasFiles) {
  if (installation.create) installation = {}
  const owner = installation
  owner.create = create
  return () => {
    owner.released = true
    owner.create = undefined
    if (installation === owner) installation = {}
  }
}
export function canvasFiles (): CanvasFiles {
  const owner = installation
  let files = owner.create?.()
  function current () {
    if (owner.released) throw new Error('canvas file service released')
    files ??= owner.create?.()
    if (!files) throw new Error('canvas file service unavailable')
    return files
  }
  return {
    closed: () => !!owner.released || !!files?.closed?.(),
    readBase64 (path) {
      const manager = current()
      if (!manager.readBase64) throw new Error('canvas file service unavailable')
      return manager.readBase64(path)
    },
    async read (path) { return current().read(path) },
    save (data, type) { return current().save(data, type) }
  }
}
export type ExportOptions = {
  x?: number, y?: number, width?: number, height?: number, destWidth?: number, destHeight?: number
  fileType?: 'png' | 'jpg', quality?: number
}
type Callbacks = {
  success?: (result: { tempFilePath: string, errMsg: string }) => void
  complete?: (result: { errMsg: string }) => void
  fail?: (result: { errMsg: string }) => void
}

export function checkSize (width: number, height: number) {
  // Check before passing sizes or row strides across JSI.
  if (![width, height].every(n => Number.isSafeInteger(n) && n > 0 && n <= 16384) || width * height > 16777216) {
    throw new RangeError('invalid canvas dimensions')
  }
}
export function pixelInfo (width: number, height: number) {
  checkSize(width, height)
  const { AlphaType, ColorType } = graphics()
  return { width, height, alphaType: AlphaType.Unpremul, colorType: ColorType.RGBA_8888 }
}
function allocate (width: number, height: number) {
  checkSize(width, height)
  const { Skia } = graphics()
  const surface = Skia.Surface.Make(width, height)
  if (!surface) throw new Error('canvas allocation failed')
  surface.getCanvas().clear(Skia.Color('transparent'))
  return surface
}

export class CanvasImage {
  private current = ''
  private version = 0
  image?: SkImage
  onload?: () => void
  onerror?: (error: unknown) => void
  constructor (private owner: CanvasNode) {}
  get width () { return this.image?.width() ?? 0 }
  get height () { return this.image?.height() ?? 0 }
  get naturalWidth () { return this.width }
  get naturalHeight () { return this.height }
  get complete () { return !!this.image }
  get src () { return this.current }
  set src (path: string) {
    const request = ++this.version
    this.current = path
    this.image = undefined
    if (!path) return
    void this.owner.load(path).then(image => {
      if (this.owner.closed || request !== this.version) return
      this.image = image
      this.onload?.()
    }, error => {
      if (!this.owner.closed && request === this.version) this.onerror?.(error)
    })
  }
}

export class CanvasNode {
  private bitmap?: SkSurface
  private context?: CanvasContext2D
  private frames = new Set<number>()
  private drawQueue = Promise.resolve()
  private revision = 0
  private w: number
  private h: number
  private detached = false
  get closed () { return this.detached || !!this.files.closed?.() }
  attach () { this.detached = false }
  changed?: () => void
  error?: (err: unknown) => void

  constructor (width: number, height: number, private files: CanvasFiles, readonly legacy = false) {
    checkSize(width, height)
    this.w = width
    this.h = height
  }
  get width () { return this.w }
  set width (n: number) { this.resize(Math.trunc(n), this.h) }
  get height () { return this.h }
  set height (n: number) { this.resize(this.w, Math.trunc(n)) }
  get surface () {
    if (this.closed) throw new Error('canvas released')
    return this.bitmap ?? (this.bitmap = allocate(this.w, this.h))
  }
  resize (width: number, height: number) {
    if (this.closed) throw new Error('canvas released')
    checkSize(width, height)
    this.w = width
    this.h = height
    this.revision++
    this.bitmap?.dispose()
    this.bitmap = undefined
    this.context?.resetState()
    this.changed?.()
  }
  getContext (type: string) {
    if (type !== '2d' || this.closed) return null
    return this.context ?? (this.context = new CanvasContext2D(this))
  }
  createImage () { return new CanvasImage(this) }
  createPath2D (path?: CanvasPath | string) { return new CanvasPath(path) }
  createImageData (width = this.w, height = this.h) {
    checkSize(width, height)
    return { width, height, data: new Uint8ClampedArray(width * height * 4) }
  }
  async load (path: string): Promise<SkImage> {
    if (this.closed) throw new Error('canvas released')
    const { Skia } = graphics()
    const inline = /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,/i.exec(path)
    const data = inline ? Skia.Data.fromBase64(path.slice(inline[0].length)) : Skia.Data.fromBytes(await this.files.read(path))
    try {
      if (this.closed) throw new Error('canvas released')
      const image = Skia.Image.MakeImageFromEncoded(data)
      if (!image) throw new Error('invalid canvas image')
      try { checkSize(image.width(), image.height()) } catch (error) { image.dispose(); throw error }
      return image
    } finally { data.dispose() }
  }
  snapshot () {
    this.surface.flush()
    return this.surface.makeImageSnapshot()
  }
  enqueue (prepare: () => Promise<() => void>, callback?: () => void) {
    const version = this.revision
    const valid = () => !this.closed && this.revision === version
    this.drawQueue = this.drawQueue.then(async () => {
      if (!valid()) return
      const draw = await prepare()
      // An asynchronous image may have finished after a resize or route disposal.
      if (!valid()) return
      draw()
      if (valid()) { this.changed?.(); callback?.() }
    }).catch(error => { if (valid()) this.error?.(error) })
  }
  settled () { return this.drawQueue }
  requestAnimationFrame (callback: (time: number) => void) {
    if (this.closed) throw new Error('canvas released')
    const id = requestAnimationFrame(time => {
      this.frames.delete(id)
      if (!this.closed) callback(time)
    })
    this.frames.add(id)
    return id
  }
  cancelAnimationFrame (id: number) {
    if (this.frames.delete(id)) cancelAnimationFrame(id)
  }
  release () {
    this.detached = true
    this.revision++
    this.frames.forEach(id => cancelAnimationFrame(id))
    this.frames.clear()
    this.bitmap?.dispose()
    this.bitmap = undefined
    this.context = undefined
    this.changed = this.error = undefined
  }
  private encode<T> (opts: ExportOptions, encode: (img: SkImage, format: number, quality: number) => T): T {
    const { Skia, ImageFormat, FilterMode, MipmapMode } = graphics()
    const { x = 0, y = 0, width = this.w - x, height = this.h - y, fileType = 'png', quality = 1 } = opts
    if (fileType !== 'png' && fileType !== 'jpg') throw new Error('invalid fileType')
    if (![x, y, width, height].every(Number.isFinite) || width <= 0 || height <= 0 ||
        x < 0 || y < 0 || x + width > this.w || y + height > this.h) throw new Error('invalid crop')
    const dw = Math.round(opts.destWidth ?? width)
    const dh = Math.round(opts.destHeight ?? height)
    checkSize(dw, dh)
    const original = this.snapshot()
    let copy: SkSurface | undefined
    let image = original
    try {
      if (x || y || width !== this.w || height !== this.h || dw !== width || dh !== height) {
        copy = allocate(dw, dh)
        copy.getCanvas().drawImageRectOptions(original, Skia.XYWHRect(x, y, width, height),
          Skia.XYWHRect(0, 0, dw, dh), FilterMode.Linear, MipmapMode.None)
        copy.flush()
        image = copy.makeImageSnapshot()
      }
      return encode(image, fileType === 'jpg' ? ImageFormat.JPEG : ImageFormat.PNG,
        quality > 0 && quality <= 1 ? Math.round(quality * 100) : 100)
    } finally {
      if (image !== original) image.dispose()
      original.dispose()
      copy?.dispose()
    }
  }
  toDataURL (type = 'image/png', quality = 1) {
    const jpg = type === 'image/jpeg' || type === 'image/jpg'
    return (jpg ? 'data:image/jpeg;base64,' : 'data:image/png;base64,') +
      this.encode({ fileType: jpg ? 'jpg' : 'png', quality }, (img, fmt, q) => img.encodeToBase64(fmt, q))
  }
  async export (opts: ExportOptions) {
    await this.settled()
    const encoded = this.encode(opts, (img, fmt, q) => img.encodeToBytes(fmt, q))
    if (!encoded.length) throw new Error('canvas encoding failed')
    return { tempFilePath: this.files.save(encoded, opts.fileType ?? 'png') }
  }
  toTempFilePath (opts: ExportOptions & Callbacks) {
    void this.export(opts).then(data => {
      const result = { errMsg: 'toTempFilePath:ok', ...data }
      try { opts.success?.(result) } finally { opts.complete?.(result) }
    }, cause => {
      const result = { errMsg: 'toTempFilePath:fail ' + cause.message }
      try { opts.fail?.(result) } finally { opts.complete?.(result) }
    })
  }
}
