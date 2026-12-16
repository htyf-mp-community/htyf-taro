import type { SkImage } from '@shopify/react-native-skia'
import { type CanvasFiles, graphics, checkSize, pixelInfo } from '../Canvas/surface'

type Result = { errMsg: string, tempFilePath?: string, data?: ArrayBuffer }
type Options = {
  format?: 'png' | 'rgba'
  type?: 'file' | 'arraybuffer'
  success?: (result: Result) => void
  fail?: (result: Result) => void
  complete?: (result: Result) => void
}

export class SnapshotNode {
  private revision = 0
  private attached = false
  private frozen?: SkImage
  private w = 0
  private h = 0

  constructor (private capture: () => Promise<SkImage | null>, private files: CanvasFiles) {}
  get width () { return this.w }
  get height () { return this.h }
  private check (revision: number) {
    if (!this.attached || this.files.closed?.()) throw new Error('snapshot released')
    if (revision !== this.revision) throw new Error('snapshot changed')
    checkSize(this.w, this.h)
  }
  attach () { this.attached = true }
  release () {
    this.attached = false
    this.reset()
  }
  reset (width = 0, height = 0) {
    this.revision++
    this.frozen?.dispose()
    this.frozen = undefined
    this.w = width
    this.h = height
  }
  private async read<T> (use: (image: SkImage) => T, freeze = false) {
    const revision = this.revision
    this.check(revision)
    if (this.frozen) return use(this.frozen)
    const image = await this.capture()
    if (!image) throw new Error('snapshot capture failed')
    try {
      this.check(revision)
      checkSize(image.width(), image.height())
      // Native layouts can round the two edges independently at fractional DPR.
      this.w = image.width()
      this.h = image.height()
      const result = use(image)
      if (freeze) this.frozen = image
      return result
    } finally {
      if (image !== this.frozen) image.dispose()
    }
  }
  freeze () {
    return this.read(image => {
      const data = image.encodeToBase64(graphics().ImageFormat.PNG)
      if (!data) throw new Error('snapshot encoding failed')
      return 'data:image/png;base64,' + data
    }, true)
  }
  private async export (options: Options) {
    const { format = 'png', type = 'file' } = options
    if (format !== 'png' && format !== 'rgba') throw new Error('invalid format')
    if (type !== 'file' && type !== 'arraybuffer') throw new Error('invalid type')
    return this.read(image => {
      const bytes = format === 'png'
        ? image.encodeToBytes(graphics().ImageFormat.PNG)
        : image.readPixels(0, 0, pixelInfo(image.width(), image.height()))
      if (!bytes || !bytes.length || bytes.BYTES_PER_ELEMENT !== 1 ||
          (format === 'rgba' && bytes.length !== this.w * this.h * 4)) throw new Error('snapshot encoding failed')
      const data = new Uint8Array(bytes)
      return type === 'arraybuffer' ? { data: data.buffer } : { tempFilePath: this.files.save(data, format) }
    })
  }
  takeSnapshot (options: Options = {}): Promise<Result> {
    const result = this.export(options).then(
      data => ({ ...data, errMsg: 'takeSnapshot:ok' }),
      error => { throw { errMsg: 'takeSnapshot:fail ' + (error instanceof Error ? error.message : String(error)) } }
    )
    void result.then(
      value => { try { options?.success?.(value) } finally { options?.complete?.(value) } },
      error => { try { options?.fail?.(error) } finally { options?.complete?.(error) } }
    ).catch(error => console.error('takeSnapshot callback error', error))
    return result
  }
}
