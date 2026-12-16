import { Image } from 'react-native'
import { isBufferURL } from './bufferURL'
import { invoke } from '../utils/result'

type Metadata = {
  orientation: keyof Taro.getImageInfo.Orientation
  type: string
  width?: number
  height?: number
}
const orientations = ['up', 'up-mirrored', 'down', 'down-mirrored', 'left-mirrored', 'right', 'right-mirrored', 'left'] as const

// Only inspect the header. A large image should not be copied into the JS heap for metadata.
export function imageHeader (bytes: Uint8Array, path: string): Metadata {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length)
  const extension = path.split(/[?#]/)[0].match(/\.(png|jpe?g|gif|bmp|webp|heic|heif|avif|svg)$/i)?.[1].toLowerCase()
  const result: Metadata = { type: extension === 'jpg' ? 'jpeg' : extension ?? '', orientation: 'up' }
  const ascii = (start: number, length: number) => String.fromCharCode(...bytes.subarray(start, start + length))
  if (bytes.length >= 24 && view.getUint32(0) === 0x89504e47 && ascii(12, 4) === 'IHDR') {
    return { ...result, type: 'png', width: view.getUint32(16), height: view.getUint32(20) }
  }
  if (bytes.length >= 10 && ascii(0, 3) === 'GIF') {
    return { ...result, type: 'gif', width: view.getUint16(6, true), height: view.getUint16(8, true) }
  }
  if (ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') result.type = 'webp'
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return result
  result.type = 'jpeg'
  let pos = 2
  while (pos + 4 <= bytes.length && bytes[pos] === 0xff) {
    const marker = bytes[pos + 1]
    if (marker === 0xda || marker === 0xd9) break
    if (marker === 0xff) { pos++; continue }
    const length = view.getUint16(pos + 2)
    const end = pos + 2 + length
    if (length < 2 || end > bytes.length) break
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker) && length >= 7) {
      result.height = view.getUint16(pos + 5)
      result.width = view.getUint16(pos + 7)
    }
    if (marker === 0xe1 && length >= 16 && ascii(pos + 4, 6) === 'Exif\0\0') {
      const tiff = pos + 10
      const little = ascii(tiff, 2) === 'II'
      const directory = tiff + view.getUint32(tiff + 4, little)
      if (directory + 2 <= end && view.getUint16(tiff + 2, little) === 42) {
        const count = view.getUint16(directory, little)
        for (let i = 0; i < count; i++) {
          const offset = directory + 2 + i * 12
          if (offset + 12 > end) break
          if (view.getUint16(offset, little) !== 0x112) continue
          result.orientation = orientations[view.getUint16(offset + 8, little) - 1] ?? 'up'
          break
        }
      }
    }
    pos = end
  }
  return result
}

type Download = (url: string) => Promise<{ tempFilePath: string, statusCode: number }>
type Files = Pick<ReturnType<typeof import('./files').createFileApi>, 'uploadPath' | 'readHeader' | 'imageSource'>

export function imageInfo (option: Taro.getImageInfo.Option, files: Files, download: Download) {
  return invoke('getImageInfo', option, async () => {
    let path = option?.src
    if (!path || typeof path !== 'string') throw new Error('invalid src')
    if (/^https?:\/\//i.test(path)) {
      const file = await download(path)
      if (file.statusCode < 200 || file.statusCode >= 300) throw new Error('HTTP ' + file.statusCode)
      path = file.tempFilePath
    }
    const local = /^(wxfile|file|content):\/\//.test(path)
    const memory = isBufferURL(path)
    if (local && !memory) path = files.uploadPath(path)
    const uri = memory ? files.imageSource(path) : path
    const info = imageHeader(local ? files.readHeader(path) : new Uint8Array(), path)
    const size = await new Promise<{ width: number, height: number }>((resolve, reject) => {
      Image.getSize(uri, (width, height) => resolve({ width, height }), reject)
    })
    return { path, type: info.type, orientation: info.orientation, width: info.width || size.width, height: info.height || size.height }
  })
}
