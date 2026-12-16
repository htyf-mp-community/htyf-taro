import type Taro from '@tarojs/taro'
import { fromByteArray } from 'base64-js'

const prefix = 'wxfile://buffer/'
export function isBufferURL (url: unknown): url is `wxfile://buffer/${string}` {
  return typeof url === 'string' && url.startsWith(prefix)
}

export function createBufferStore () {
  // Even two live instances of the same app have separate namespaces. A URL
  // never grants access to a disk path, and only its issuing store can resolve it.
  const namespace = prefix + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2) + '/'
  const entries = new Map<string, { bytes: Uint8Array, created: number }>()
  let id = 0
  let closed = false
  function createBufferURL (input: Parameters<typeof Taro.createBufferURL>[0]) {
    if (closed) throw new Error('createBufferURL:fail application closed')
    let bytes: Uint8Array
    if (ArrayBuffer.isView(input) && !(input instanceof DataView)) {
      bytes = new Uint8Array(input.buffer, input.byteOffset, input.byteLength)
    } else if (input instanceof ArrayBuffer) {
      bytes = new Uint8Array(input)
    } else throw new TypeError('createBufferURL:fail expected ArrayBuffer or TypedArray')
    const url = namespace + (++id)
    entries.set(url, { bytes: new Uint8Array(bytes), created: Math.floor(Date.now() / 1000) })
    return url
  }
  function revokeBufferURL (url: string) { entries.delete(url) }
  function get (url: string) {
    const entry = entries.get(url)
    if (!entry) throw new Error('invalid or revoked buffer URL')
    return entry
  }
  return {
    api: { createBufferURL, revokeBufferURL }, get,
    dispose () { closed = true; entries.clear() }
  }
}

export function imageDataURL (bytes: Uint8Array) {
  const signature = String.fromCharCode(...bytes.subarray(0, 12))
  const type = signature.startsWith('\x89PNG\r\n\x1a\n') ? 'png'
    : signature.startsWith('\xff\xd8\xff') ? 'jpeg'
      : signature.startsWith('GIF8') ? 'gif'
        : signature.startsWith('RIFF') && signature.endsWith('WEBP') ? 'webp'
          : signature.startsWith('BM') ? 'bmp' : undefined
  if (!type) throw new Error('unsupported image data')
  return 'data:image/' + type + ';base64,' + fromByteArray(bytes)
}
