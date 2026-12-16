import { fromByteArray, toByteArray } from 'base64-js'

// Provided by Expo's winter runtime. RN's ambient types omit these globals.
declare const TextEncoder: new () => { encode(data: string): Uint8Array }
declare const TextDecoder: new () => { decode(data: Uint8Array): string }

type Encoding = keyof Taro.FileSystemManager.Encoding

export function encodeFile (data: string | ArrayBuffer, encoding: Encoding = 'utf8') {
  if (data instanceof ArrayBuffer) return new Uint8Array(data)
  if (typeof data !== 'string') throw new Error('invalid data')
  switch (encoding) {
    case 'utf8': case 'utf-8': return new TextEncoder().encode(data)
    case 'base64': return toByteArray(data)
    case 'hex': {
      if (!/^(?:[0-9a-f]{2})*$/i.test(data)) throw new Error('invalid hex data')
      return Uint8Array.from(data.match(/../g) ?? [], item => parseInt(item, 16))
    }
    case 'ascii': case 'binary': case 'latin1':
      return Uint8Array.from({ length: data.length }, (_, i) => data.charCodeAt(i))
    case 'ucs2': case 'ucs-2': case 'utf16le': case 'utf-16le': {
      const bytes = new Uint8Array(data.length * 2)
      const view = new DataView(bytes.buffer)
      for (let i = 0; i < data.length; i++) view.setUint16(i * 2, data.charCodeAt(i), true)
      return bytes
    }
    default: throw new Error('invalid encoding')
  }
}

export function decodeFile (bytes: Uint8Array, encoding?: Encoding): ArrayBuffer | string {
  switch (encoding) {
    case undefined: return new Uint8Array(bytes).buffer
    case 'utf8': case 'utf-8': return new TextDecoder().decode(bytes)
    case 'base64': return fromByteArray(bytes)
    case 'hex': return Array.from(bytes, item => item.toString(16).padStart(2, '0')).join('')
    case 'ascii': case 'binary': case 'latin1':
      return Array.from(bytes, value => String.fromCharCode(encoding === 'ascii' ? value & 127 : value)).join('')
    case 'ucs2': case 'ucs-2': case 'utf16le': case 'utf-16le': {
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
      let text = ''
      for (let i = 0; i + 1 < bytes.length; i += 2) text += String.fromCharCode(view.getUint16(i, true))
      return text
    }
    default: throw new Error('invalid encoding')
  }
}
