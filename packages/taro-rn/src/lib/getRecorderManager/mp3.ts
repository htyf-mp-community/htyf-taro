import { Mp3Encoder } from '@breezystack/lamejs'

// Input from expo-audio is interleaved, little-endian signed 16-bit PCM.
// Feed the encoder at most one MPEG-1 audio granule pair per call.
export function createEncoder (rate: number, channels: number, bitRate: number) {
  if (typeof Mp3Encoder !== 'function') throw new Error('MP3 encoder unavailable')
  const encoder = new Mp3Encoder(channels, rate, Math.round(bitRate / 1000))
  return {
    encode (pcm: Int16Array, write: (encoded: Uint8Array) => void) {
      for (let i = 0; i < pcm.length; i += 1152 * channels) {
        const count = Math.min(1152, (pcm.length - i) / channels)
        if (channels === 1) {
          write(encoder.encodeBuffer(pcm.subarray(i, i + count)))
        } else {
          const left = new Int16Array(count)
          const right = new Int16Array(count)
          for (let j = 0; j < count; j++) {
            left[j] = pcm[i + j * 2]
            right[j] = pcm[i + j * 2 + 1]
          }
          write(encoder.encodeBuffer(left, right))
        }
      }
    },
    flush: () => encoder.flush()
  }
}
