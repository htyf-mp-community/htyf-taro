import { AudioModule, type AudioStreamFileRecordingResult } from 'expo-audio'

type FileInfo = AudioStreamFileRecordingResult
type Format = 'wav' | 'pcm'

// The stream writer always produces a 44-byte header for 16-bit PCM WAV.
// On resume, append only the samples and update both RIFF length fields.
function append (first: FileInfo, part: FileInfo, format: Format): FileInfo {
  if (part.sampleRate !== first.sampleRate || part.channels !== first.channels || part.encoding !== first.encoding) {
    throw new Error('audio input format changed')
  }
  const { File, FileMode } = require('expo-file-system') as typeof import('expo-file-system')
  const header = format === 'wav' ? 44 : 0
  const file = new File(part.uri)
  const input = file.open(FileMode.ReadOnly)
  try {
    const output = new File(first.uri).open(FileMode.ReadWrite)
    try {
      input.offset = header
      output.offset = first.size
      let remaining = part.size - header
      while (remaining > 0) {
        const bytes = input.readBytesSync(Math.min(remaining, 65536))
        if (!bytes.length) throw new Error('incomplete recording')
        output.writeBytesSync(bytes)
        remaining -= bytes.length
      }
      const size = first.size + part.size - header
      if (header) {
        const length = new DataView(new ArrayBuffer(4))
        for (const [offset, value] of [[4, size - 8], [40, size - header]]) {
          length.setUint32(0, value, true)
          output.offset = offset
          output.writeBytesSync(new Uint8Array(length.buffer))
        }
      }
      return { ...first, duration: first.duration + part.duration, size }
    } finally { output.close() }
  } finally {
    input.close()
    file.delete()
  }
}

export function createStreamCapture (format: Format, sampleRate: number, channels: number) {
  const stream = new AudioModule.AudioStream({ sampleRate, channels, encoding: 'int16' })
  let recording = false
  let result: FileInfo | undefined
  async function start () {
    await stream.start()
    try {
      await stream.startFileRecordingAsync({ format })
      recording = true
    } catch (cause) { stream.stop(); throw cause }
  }
  async function pause () {
    if (!recording) return
    recording = false
    try {
      const file = await stream.stopFileRecordingAsync()
      result = result ? append(result, file, format) : file
    } finally { stream.stop() }
  }
  return {
    start, pause, resume: start,
    async stop () {
      await pause()
      if (!result) throw new Error('recording is empty')
      return { duration: Math.round(result.duration * 1000), fileSize: result.size, tempFilePath: result.uri }
    },
    release () {
      if (stream.isStreaming) stream.stop()
      stream.release()
    }
  }
}
