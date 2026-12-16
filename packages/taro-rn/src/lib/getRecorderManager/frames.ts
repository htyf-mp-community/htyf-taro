import { AudioModule, type AudioStreamBuffer } from 'expo-audio'
import type { createEncoder } from './mp3'

type Frame = Taro.RecorderManager.OnFrameRecordedCallbackResult
let sequence = 0

// Keep at most one unfinished frame and mark the last one even if the final
// write happens to be an exact multiple of frameSize.
function frames (size: number, emit: (frame: Frame) => void) {
  let frame = new Uint8Array(size)
  let count = 0
  return {
    write (chunk: Uint8Array) {
      let offset = 0
      while (offset < chunk.byteLength) {
        if (count === size) {
          emit({ frameBuffer: frame.buffer, isLastFrame: false })
          frame = new Uint8Array(size)
          count = 0
        }
        const length = Math.min(size - count, chunk.byteLength - offset)
        frame.set(chunk.subarray(offset, offset + length), count)
        count += length
        offset += length
      }
    },
    finish () {
      if (count) emit({ frameBuffer: frame.slice(0, count).buffer, isLastFrame: true })
    }
  }
}

export function createFrameCapture (
  options: Taro.RecorderManager.StartOption,
  emit: (frame: Frame) => void, onError: (message: string) => void
) {
  const { sampleRate = 44100, numberOfChannels = 1, frameSize = 0 } = options
  const mp3 = options.format === 'mp3'
  // Only load the software encoder for MP3. Unframed PCM and WAV use the native writer.
  const codec = mp3 ? require('./mp3') as typeof import('./mp3') : undefined
  const { File, Paths, FileMode } = require('expo-file-system') as typeof import('expo-file-system')
  const output = new File(Paths.cache, 'htyf-record-' + Date.now() + '-' + (++sequence) + (mp3 ? '.mp3' : '.pcm'))
  const stream = new AudioModule.AudioStream({ sampleRate, channels: numberOfChannels, encoding: 'int16' })
  const chunks = frameSize > 0 ? frames(frameSize * 1024, emit) : undefined
  let file: ReturnType<typeof output.open> | undefined
  let encoder: ReturnType<typeof createEncoder> | undefined
  let input: Pick<AudioStreamBuffer, 'sampleRate' | 'channels'> | undefined
  let samples = 0, size = 0
  let recording = false, created = false, completed = false

  function write (data: Uint8Array) {
    if (!file || !data.length) return
    // LAME returns signed bytes in some builds, the file and frame APIs take unsigned bytes.
    const bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
    file.writeBytesSync(bytes)
    size += bytes.byteLength
    chunks?.write(bytes)
  }
  const subscription = stream.addListener('audioStreamBuffer', buffer => {
    if (!recording) return
    try {
      const { sampleRate: rate, channels, data } = buffer
      if (!Number.isFinite(rate) || rate <= 0 || ![1, 2].includes(channels) || data.byteLength % (channels * 2)) {
        throw new Error('invalid PCM buffer')
      }
      if (!input) {
        input = { sampleRate: rate, channels }
        encoder = codec?.createEncoder(rate, channels, options.encodeBitRate ?? (rate < 32000 ? 48000 : 128000))
      } else if (input.sampleRate !== rate || input.channels !== channels) {
        throw new Error('audio input format changed')
      }
      if (encoder) encoder.encode(new Int16Array(data), write)
      else write(new Uint8Array(data))
      samples += data.byteLength / (2 * channels)
    } catch (cause) {
      recording = false
      onError(cause instanceof Error ? cause.message : String(cause))
    }
  })
  async function start () {
    if (!file) {
      output.create()
      created = true
      file = output.open(FileMode.ReadWrite)
    }
    await stream.start()
    recording = true
  }
  async function pause () {
    recording = false
    if (stream.isStreaming) stream.stop()
  }
  return {
    start, pause, resume: start,
    async stop () {
      await pause()
      if (!input || !samples) throw new Error('recording is empty')
      if (encoder) write(encoder.flush())
      file?.close()
      file = undefined
      chunks?.finish()
      completed = true
      return { tempFilePath: output.uri, duration: Math.round(samples * 1000 / input.sampleRate), fileSize: size }
    },
    release () {
      recording = false
      subscription.remove()
      if (stream.isStreaming) stream.stop()
      stream.release()
      file?.close()
      if (created && !completed && output.exists) output.delete()
    }
  }
}
