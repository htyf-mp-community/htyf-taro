import { arrayBufferToBase64 } from '../src/lib/arrayBufferToBase64'
import { base64ToArrayBuffer } from '../src/lib/base64ToArrayBuffer'

const Taro = { base64ToArrayBuffer, arrayBufferToBase64 }

describe('base64 and arrayBuffer', () => {
  describe('arrayBufferToBase64', () => {
    test('能正常转换为base64', () => {
      const expectBase64 = 'CxZY'
      const arrayBuffer = new Uint8Array([11, 22, 88])
      const base64 = Taro.arrayBufferToBase64(arrayBuffer)
      expect(base64).toBe(expectBase64)
    })
  })

  describe('base64ToArrayBuffer', () => {
    test('能正常转换为ArrayBuffer', () => {
      const base64 = 'CxZY'
      const arrayBuffer = Taro.base64ToArrayBuffer(base64)
      expect(arrayBuffer).toBeInstanceOf(ArrayBuffer)
      const bytes = new Uint8Array(arrayBuffer)
      expect(bytes[0]).toBe(11)
      expect(bytes[1]).toBe(22)
      expect(bytes[2]).toBe(88)
    })
  })
})
