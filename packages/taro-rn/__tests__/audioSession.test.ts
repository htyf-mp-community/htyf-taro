import { Platform } from 'react-native'
import { createAudioSession } from '../src/lib/audioContext'
import { createRecorder } from '../src/lib/getRecorderManager'
import { AudioModule, createAudioPlayer, requestRecordingPermissionsAsync, setAudioModeAsync } from 'expo-audio'

jest.mock('expo-audio', () => ({
  createAudioPlayer: jest.fn(), setAudioModeAsync: jest.fn(async () => {}),
  requestRecordingPermissionsAsync: jest.fn(async () => ({ granted: true })),
  RecordingPresets: { HIGH_QUALITY: { android: {}, ios: {} } },
  AudioModule: { AudioRecorder: jest.fn(), AudioStream: jest.fn() }
}))
jest.mock('expo-file-system/legacy', () => ({ getInfoAsync: async () => ({ exists: true, size: 1234 }) }))
jest.mock('expo-file-system', () => {
  const store = new Map()
  return {
    store,
    Paths: { cache: 'cache' },
    FileMode: { ReadOnly: 'r', ReadWrite: 'rw' },
    File: class {
      uri: string
      constructor (value: string, name?: string) { this.uri = name ? value + '/' + name : value }
      create () { store.set(this.uri, new Uint8Array()) }
      get exists () { return store.has(this.uri) }
      delete () { store.delete(this.uri) }
      open () {
        const key = this.uri
        return {
          offset: 0, close () {},
          writeBytesSync (bytes: Uint8Array) {
            const previous = store.get(key)
            const out = new Uint8Array(Math.max(previous.length, this.offset + bytes.length))
            out.set(previous)
            out.set(bytes, this.offset)
            this.offset += bytes.length
            store.set(key, out)
          },
          readBytesSync (n: number) {
            const out = store.get(key).slice(this.offset, this.offset + n)
            this.offset += out.length
            return out
          }
        }
      }
    }
  }
})

async function settle () {
  for (let i = 0; i < 16; ++i) await Promise.resolve()
}

const player = () => {
  let listener: (status: any) => void
  return {
    playing: false, currentTime: 0, playbackRate: 1, volume: 1,
    addListener: (_: string, fn: typeof listener) => { listener = fn; return { remove: jest.fn() } },
    status (change = {}) {
      listener({ isLoaded: true, duration: 10, playing: this.playing, currentTime: this.currentTime, ...change })
    },
    play: jest.fn(function (this: any) { this.playing = true; this.status() }),
    pause: jest.fn(function (this: any) { this.playing = false; this.status() }),
    seekTo: jest.fn(async function (this: any, value) { this.currentTime = value }),
    remove: jest.fn()
  }
}
const recorder = () => ({
  uri: 'file:///recording.m4a', active: false,
  addListener: jest.fn(() => ({ remove: jest.fn() })),
  getStatus () { return { durationMillis: this.active ? 900 : 0 } },
  record: jest.fn(function (this: any) { this.active = true }),
  pause: jest.fn(), stop: jest.fn(async function (this: any) { this.active = false }),
  release: jest.fn(), prepareToRecordAsync: jest.fn(async () => {}),
  getAvailableInputs: () => [{ type: 'MicrophoneBuiltIn', uid: 'built' }, { type: 'HeadsetMic', uid: 'external' }],
  setInput: jest.fn()
})
const originalOS = Platform.OS
afterEach(() => {
  jest.useRealTimers()
  jest.clearAllMocks()
  Platform.OS = originalOS
})

it('plays once, replaces the source, removes one listener and ignores stale native updates', async () => {
  const a = createAudioSession(path => 'file:///' + path), b = createAudioSession(x => x)
  const one = player(), two = player(), three = player()
  ;(createAudioPlayer as jest.Mock).mockReturnValueOnce(one).mockReturnValueOnce(two).mockReturnValueOnce(three)
  await a.api.setInnerAudioOption({ mixWithOther: false, obeyMuteSwitch: false })
  const ctx = a.api.createInnerAudioContext()
  const first = jest.fn(), second = jest.fn(), ended = jest.fn(), stopped = jest.fn()
  ctx.onPlay(first)
  ctx.onPlay(second)
  ctx.onEnded(ended)
  ctx.onStop(stopped)
  ctx.offPlay(first)
  ctx.startTime = 2
  ctx.playbackRate = 1.25
  ctx.autoplay = true
  ctx.src = 'first.mp3'
  await settle()
  expect(one.seekTo).toHaveBeenCalledWith(2)
  expect(one.playbackRate).toBe(1.25)
  expect(setAudioModeAsync).toHaveBeenLastCalledWith(expect.objectContaining({ interruptionMode: 'doNotMix', playsInSilentMode: true }))
  one.status()
  expect(second).toHaveBeenCalledTimes(1)
  expect(first).not.toHaveBeenCalled()
  ctx.src = 'https://audio.test/second.mp3'
  await settle()
  expect(one.remove).toHaveBeenCalledTimes(1)
  one.status({ didJustFinish: true })
  expect(ended).not.toHaveBeenCalled()
  two.status({ currentTime: 4 })
  expect(ctx.buffered).toBe(4)
  expect(ctx.currentTime).toBe(4)
  ctx.stop()
  expect(stopped).toHaveBeenCalledTimes(1)
  const other = b.api.createInnerAudioContext()
  other.src = 'third'
  other.play()
  await settle()
  expect(setAudioModeAsync).toHaveBeenLastCalledWith(expect.objectContaining({ interruptionMode: 'mixWithOthers', playsInSilentMode: false }))
  a.dispose()
  ctx.destroy()
  expect(two.remove).toHaveBeenCalledTimes(1)
  expect(three.remove).not.toHaveBeenCalled()
  b.dispose()
})

it('keeps stopped audio at zero when an earlier seek or native progress arrives late', async () => {
  const device = player()
  let finish!: () => void
  device.seekTo.mockImplementationOnce(() => new Promise<void>(resolve => { finish = resolve }))
  ;(createAudioPlayer as jest.Mock).mockReturnValueOnce(device)
  const session = createAudioSession(x => x)
  const ctx = session.api.createInnerAudioContext()
  const seeked = jest.fn(), stopped = jest.fn()
  ctx.onSeeked(seeked)
  ctx.onStop(stopped)
  ctx.src = 'sample.mp3'
  device.currentTime = 3
  ctx.seek(8)
  ctx.stop()
  finish()
  await settle()
  device.status({ currentTime: 8, playing: true })
  expect(ctx.currentTime).toBe(0)
  expect(ctx.paused).toBe(true)
  expect(stopped).toHaveBeenCalledTimes(1)
  expect(seeked).not.toHaveBeenCalled()
  ctx.seek(2)
  await settle()
  expect(ctx.currentTime).toBe(2)
  expect(seeked).toHaveBeenCalledTimes(1)
  session.dispose()
})

it('only finishes the most recent seek on the same audio source', async () => {
  const device = player()
  let finish!: () => void
  device.seekTo.mockImplementationOnce(() => new Promise<void>(resolve => { finish = resolve }))
  ;(createAudioPlayer as jest.Mock).mockReturnValueOnce(device)
  const session = createAudioSession(x => x)
  const ctx = session.api.createInnerAudioContext()
  const seeked = jest.fn()
  ctx.onSeeked(seeked)
  ctx.src = 'sample.mp3'
  ctx.seek(8)
  ctx.seek(2)
  await settle()
  finish()
  await settle()
  expect(ctx.currentTime).toBe(2)
  expect(seeked).toHaveBeenCalledTimes(1)
  session.dispose()
})

it('does not play if the context is destroyed while audio mode changes', async () => {
  const device = player()
  ;(createAudioPlayer as jest.Mock).mockReturnValueOnce(device)
  const session = createAudioSession(x => x)
  const ctx = session.api.createInnerAudioContext()
  ctx.src = 'https://audio.test/one'
  ctx.play()
  session.dispose()
  await settle()
  expect(device.remove).toHaveBeenCalledTimes(1)
  expect(device.play).not.toHaveBeenCalled()
})

it('resumes the same voice, limits playback, and refuses an unregistered local file', async () => {
  const allowed = 'wxfile://tmp/voice'
  const session = createAudioSession(path => {
    if (path !== allowed) throw new Error('outside')
    return 'file:///registered.m4a'
  })
  const p = player()
  ;(createAudioPlayer as jest.Mock).mockReturnValueOnce(p)
  const done = jest.fn()
  await session.api.playVoice({ filePath: allowed, duration: 2, complete: done })
  expect(done).toHaveBeenCalledWith({ errMsg: 'playVoice:ok' })
  await session.api.pauseVoice()
  await session.api.playVoice({ filePath: allowed })
  expect(createAudioPlayer).toHaveBeenCalledTimes(1)
  expect(p.play).toHaveBeenCalledTimes(2)
  p.status({ currentTime: 2 })
  expect(p.remove).toHaveBeenCalledTimes(1)
  await expect(session.api.playVoice({ filePath: '/other' })).rejects.toEqual({ errMsg: 'playVoice:fail outside' })
  session.dispose()
})

it('settles legacy recording only at stop, preserves Android pre-stop duration and isolates the mic', async () => {
  const native = recorder(), allowed = jest.fn(), done = jest.fn()
  ;(AudioModule.AudioRecorder as jest.Mock).mockImplementationOnce(() => native)
  const a = createRecorder(allowed), b = createRecorder(jest.fn())
  const result = a.api.startRecord({ success: done })
  const onStop = jest.fn()
  a.api.getRecorderManager().onStop(onStop)
  await settle()
  expect(native.record).toHaveBeenCalledTimes(1)
  expect(done).not.toHaveBeenCalled()
  await expect(b.api.startRecord()).rejects.toEqual({ errMsg: 'startRecord:fail microphone in use' })
  await expect(b.api.stopRecord()).rejects.toEqual({ errMsg: 'stopRecord:fail not recording' })
  await expect(a.api.stopRecord()).resolves.toEqual({ errMsg: 'stopRecord:ok' })
  await expect(result).resolves.toEqual({ errMsg: 'startRecord:ok', tempFilePath: native.uri })
  expect(onStop).toHaveBeenCalledWith({ tempFilePath: native.uri, duration: 900, fileSize: 1234 })
  expect(allowed).toHaveBeenCalledWith(native.uri)
  expect(done).toHaveBeenCalledTimes(1)
  expect(native.release).toHaveBeenCalledTimes(1)
  a.dispose()
  b.dispose()
})

it('stops legacy recording automatically after one minute', async () => {
  jest.useFakeTimers()
  const native = recorder()
  ;(AudioModule.AudioRecorder as jest.Mock).mockImplementationOnce(() => native)
  const a = createRecorder(jest.fn())
  const result = a.api.startRecord()
  await settle()
  jest.advanceTimersByTime(59999)
  expect(native.stop).not.toHaveBeenCalled()
  jest.advanceTimersByTime(1)
  await expect(result).resolves.toMatchObject({ tempFilePath: native.uri })
  expect(native.stop).toHaveBeenCalledTimes(1)
  a.dispose()
})

it('rejects denied, cancelled or unsupported recordings without opening the microphone', async () => {
  const a = createRecorder(jest.fn())
  ;(requestRecordingPermissionsAsync as jest.Mock).mockResolvedValueOnce({ granted: false })
  const failure = jest.fn(), done = jest.fn()
  await expect(a.api.startRecord({ fail: failure, complete: done })).rejects.toEqual({ errMsg: 'startRecord:fail permission denied' })
  expect(failure).toHaveBeenCalledTimes(1)
  expect(done).toHaveBeenCalledTimes(1)
  const manager = a.api.getRecorderManager(), errors = jest.fn()
  manager.onError(errors)
  manager.start({ format: 'aac', frameSize: 8 })
  expect(errors).toHaveBeenCalledWith({ errMsg: expect.stringMatching(/^start:fail unsupported/) })
  let resolve!: (value: any) => void
  ;(requestRecordingPermissionsAsync as jest.Mock).mockReturnValueOnce(new Promise(yes => { resolve = yes }))
  const pending = a.api.startRecord()
  await settle()
  a.dispose()
  await expect(pending).rejects.toEqual({ errMsg: 'startRecord:fail cancel' })
  resolve({ granted: true })
  await settle()
  expect(AudioModule.AudioRecorder).not.toHaveBeenCalled()
})

it('lists actual iOS inputs, handles interruption and does not count paused time', async () => {
  jest.useFakeTimers()
  Platform.OS = 'ios'
  const input = recorder(), native = recorder(), remove = jest.fn()
  ;(AudioModule.AudioRecorder as jest.Mock).mockImplementationOnce(() => input).mockImplementationOnce(() => native)
  let interrupt!: (phase: 'began' | 'ended') => void
  const a = createRecorder(jest.fn(), fn => { interrupt = fn; return remove })
  const sources = await a.api.getAvailableAudioSources()
  expect(sources.audioSources).toEqual(['auto', 'buildInMic', 'headsetMic'])
  expect(input.release).toHaveBeenCalledTimes(1)
  const manager = a.api.getRecorderManager(), onStop = jest.fn(), begin = jest.fn(), end = jest.fn()
  manager.onStop(onStop)
  manager.onInterruptionBegin(begin)
  manager.onInterruptionEnd(end)
  await manager.start({ audioSource: 'headsetMic', duration: 1000 })
  expect(native.setInput).toHaveBeenCalledWith('external')
  jest.advanceTimersByTime(400)
  interrupt('began')
  await settle()
  jest.advanceTimersByTime(5000)
  expect(native.pause).toHaveBeenCalledTimes(1)
  expect(onStop).not.toHaveBeenCalled()
  interrupt('ended')
  expect(begin).toHaveBeenCalledTimes(1)
  expect(end).toHaveBeenCalledTimes(1)
  await manager.resume()
  jest.advanceTimersByTime(600)
  await settle()
  expect(onStop).toHaveBeenCalledTimes(1)
  expect(remove).toHaveBeenCalledTimes(1)
  a.dispose()
})

it.each(['wav', 'PCM'] as const)('joins paused %s segments without duplicating WAV headers', async format => {
  const store = require('expo-file-system').store
  const header = format === 'wav' ? 44 : 0
  let seq = 0
  const stream = {
    start: jest.fn(), stop: jest.fn(), release: jest.fn(), startFileRecordingAsync: jest.fn(),
    stopFileRecordingAsync: jest.fn(async () => {
      const uri = 'file:///voice-' + (++seq)
      const data = new Uint8Array(header + 8)
      data.fill(seq, header)
      store.set(uri, data)
      return { uri, size: data.byteLength, duration: 0.5, channels: 1, sampleRate: 16000, encoding: 'int16' }
    })
  }
  ;(AudioModule.AudioStream as jest.Mock).mockImplementationOnce(() => stream)
  const a = createRecorder(jest.fn())
  const manager = a.api.getRecorderManager(), done = jest.fn()
  manager.onStop(done)
  await manager.start({ format, sampleRate: 16000 })
  await manager.pause()
  await manager.resume()
  await manager.stop()
  expect(done).toHaveBeenCalledWith({ tempFilePath: 'file:///voice-1', fileSize: header + 16, duration: 1000 })
  const bytes = store.get('file:///voice-1')
  expect(bytes.slice(header)).toEqual(new Uint8Array(16).fill(1, 0, 8).fill(2, 8))
  if (header) {
    const view = new DataView(bytes.buffer)
    expect(view.getUint32(4, true)).toBe(bytes.length - 8)
    expect(view.getUint32(40, true)).toBe(16)
  }
  expect(store.has('file:///voice-2')).toBe(false)
  expect(stream.release).toHaveBeenCalledTimes(1)
  a.dispose()
})

it.each(['PCM', 'mp3'] as const)('emits %s frames whose concatenation is byte-identical to the saved recording', async format => {
  let write!: (packet: any) => void
  const remove = jest.fn()
  const stream = {
    isStreaming: false,
    addListener: (name: string, fn: typeof write) => {
      expect(name).toBe('audioStreamBuffer')
      write = fn
      return { remove }
    },
    async start () { this.isStreaming = true },
    stop () { this.isStreaming = false },
    release: jest.fn()
  }
  ;(AudioModule.AudioStream as jest.Mock).mockImplementationOnce(() => stream)
  const a = createRecorder(jest.fn())
  const manager = a.api.getRecorderManager(), done = jest.fn(), errors = jest.fn()
  const frames: Array<{ frameBuffer: ArrayBuffer, isLastFrame: boolean }> = []
  manager.onFrameRecorded(packet => frames.push(packet))
  manager.onStop(done)
  manager.onError(errors)
  await manager.start({ format, sampleRate: 16000, numberOfChannels: 1, encodeBitRate: 48000, frameSize: 1 })
  const input = Int16Array.from({ length: 16000 }, (_, i) => Math.round(12288 * Math.sin(i * 2 * Math.PI * 440 / 16000)))
  for (let from = 0; from < input.length; from += 640) {
    write({ data: input.slice(from, from + 640).buffer, sampleRate: 16000, channels: 1 })
  }
  expect(frames.length).toBeGreaterThan(1)
  await manager.stop()
  expect(errors).not.toHaveBeenCalled()
  expect(done).toHaveBeenCalledTimes(1)
  const result = done.mock.calls[0][0]
  expect(result.duration).toBe(1000)
  expect(frames.slice(0, -1).every(packet => !packet.isLastFrame && packet.frameBuffer.byteLength === 1024)).toBe(true)
  expect(frames[frames.length - 1].isLastFrame).toBe(true)
  const bytes = Buffer.concat(frames.map(packet => Buffer.from(packet.frameBuffer)))
  expect(bytes.length).toBe(result.fileSize)
  expect(bytes.equals(Buffer.from(require('expo-file-system').store.get(result.tempFilePath)))).toBe(true)
  if (format === 'PCM') expect(bytes.equals(Buffer.from(input.buffer))).toBe(true)
  else {
    expect(bytes[0]).toBe(0xff)
    expect(bytes[1] & 0xe0).toBe(0xe0)
    expect(bytes.length).toBeLessThan(input.byteLength)
  }
  expect(remove).toHaveBeenCalledTimes(1)
  expect(stream.release).toHaveBeenCalledTimes(1)
  a.dispose()
})

it('blocks legacy recording before OS access and drops an active file when permission is revoked', async () => {
  const allow = jest.fn(), failed = jest.fn(), stop = jest.fn()
  let change: (allowed: boolean) => void
  const off = jest.fn()
  const access = { request: jest.fn(async () => {}).mockRejectedValueOnce(Error('auth deny')), allowed: () => true,
    subscribe: (_key, callback) => { change = callback; return off } }
  const session = createRecorder(allow, undefined, access)
  const manager = session.api.getRecorderManager()
  manager.onError(failed)
  manager.onStop(stop)
  ;(requestRecordingPermissionsAsync as jest.Mock).mockClear()
  await expect(session.api.startRecord()).rejects.toEqual({ errMsg: 'startRecord:fail auth deny' })
  expect(requestRecordingPermissionsAsync).not.toHaveBeenCalled()
  const native = recorder()
  ;(AudioModule.AudioRecorder as jest.Mock).mockImplementationOnce(() => native)
  const result = session.api.startRecord()
  await settle()
  expect(native.record).toHaveBeenCalled()
  change!(false)
  await expect(result).rejects.toEqual({ errMsg: 'startRecord:fail auth deny' })
  expect(failed).toHaveBeenCalledTimes(2)
  expect(allow).not.toHaveBeenCalled()
  expect(stop).not.toHaveBeenCalled()
  expect(native.release).toHaveBeenCalledTimes(1)
  expect(off).toHaveBeenCalledTimes(1)
  session.dispose()
})
