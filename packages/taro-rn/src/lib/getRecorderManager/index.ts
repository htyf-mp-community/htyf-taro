import {
  AudioModule, RecordingPresets, requestRecordingPermissionsAsync,
  setAudioModeAsync, type AudioRecorder, type RecordingInput
} from 'expo-audio'
import { getInfoAsync } from 'expo-file-system/legacy'
import { AppState, Platform } from 'react-native'
import { files } from '../file'
import { withHost } from '../../utils/host'
import { invoke, failure } from '../../utils/result'
import { checkAccess, type DeviceAccess } from '../../utils/deviceAccess'
import { events } from '../../utils/task'
import { createFrameCapture } from './frames'
import { createStreamCapture } from './stream'

type Options = Taro.RecorderManager.StartOption
type Source = NonNullable<Options['audioSource']>
type Recorded = Taro.RecorderManager.OnStopCallbackResult
type Result = { errMsg: string }
type Capture = ReturnType<typeof createStreamCapture>
type Session = {
  remaining: number
  started?: number
  timer?: ReturnType<typeof setTimeout>
  device?: Capture
  accept?: (recording: Recorded) => void
  reject?: (error: Error) => void
  appState?: { remove(): void }
  unwatch?: () => void
  unwatchAccess?: () => void
  stopRequested?: boolean
}

let microphone: Session | undefined
const androidSources = ['mic', 'camcorder', 'voice_communication', 'voice_recognition'] as const

function inputSource (input: RecordingInput): Source | undefined {
  if (/BuiltInMic|MicrophoneBuiltIn/i.test(input.type)) return 'buildInMic'
  if (/HeadsetMic|MicrophoneWired|BluetoothHFP|BluetoothSCO/i.test(input.type)) return 'headsetMic'
}

function sources (opts: Taro.getAvailableAudioSources.Option = {}) {
  return invoke('getAvailableAudioSources', opts, () => {
    const supported = new Set<Source>(['auto'])
    if (Platform.OS === 'android') {
      androidSources.forEach(source => supported.add(source))
    } else if (Platform.OS === 'ios') {
      const probe = new AudioModule.AudioRecorder(RecordingPresets.HIGH_QUALITY)
      try {
        for (const input of probe.getAvailableInputs()) {
          const source = inputSource(input)
          if (source) supported.add(source)
        }
      } finally { probe.release() }
    }
    return { audioSources: [...supported] }
  })
}

function createAAC (opts: Options, onFailure: (message: string) => void, ensureActive: () => void): Capture {
  const base = RecordingPresets.HIGH_QUALITY
  const { audioSource = 'auto', sampleRate = 8000, numberOfChannels = 2, encodeBitRate = 48000 } = opts
  const appleInput = audioSource === 'buildInMic' || audioSource === 'headsetMic'
  if (audioSource !== 'auto' && (appleInput ? Platform.OS !== 'ios' :
    Platform.OS !== 'android' || !androidSources.includes(audioSource))) throw new Error('unsupported audioSource')
  const recorder: AudioRecorder = new AudioModule.AudioRecorder({
    ...base, sampleRate, numberOfChannels, bitRate: encodeBitRate,
    android: { ...base.android, sampleRate,
      audioSource: audioSource === 'auto' || appleInput ? 'default' : audioSource },
    ios: { ...base.ios, sampleRate }
  })
  let stopping = false
  const subscription = recorder.addListener('recordingStatusUpdate', status => {
    if (status.hasError && !stopping) onFailure(status.error || 'recording failed')
  })
  return {
    async start () {
      await recorder.prepareToRecordAsync()
      ensureActive()
      if (appleInput) {
        const input = recorder.getAvailableInputs().find(value => inputSource(value) === audioSource)
        if (!input) throw new Error('audioSource unavailable')
        recorder.setInput(input.uid)
      }
      recorder.record()
    },
    async pause () { recorder.pause() },
    async resume () { recorder.record() },
    async stop () {
      stopping = true
      const before = recorder.getStatus()
      const uri = recorder.uri || before.url
      await recorder.stop()
      const tempFilePath = recorder.uri || uri
      if (!tempFilePath) throw new Error('missing recording')
      const info = await getInfoAsync(tempFilePath)
      if (!info.exists || info.isDirectory || !info.size) throw new Error('recording is empty')
      return { tempFilePath, duration: before.durationMillis, fileSize: info.size }
    },
    release () {
      subscription.remove()
      recorder.release()
    }
  }
}

export function createRecorder (
  allowTemp: (path: string) => void, watch?: (callback: (phase: 'began' | 'ended') => void) => () => void,
  access?: DeviceAccess
) {
  let disposed = false
  let current: Session | undefined
  let pending = Promise.resolve()
  const start = events<Result>(), pause = events<Result>(), resume = events<Result>()
  const frame = events<Taro.RecorderManager.OnFrameRecordedCallbackResult>()
  const stop = events<Recorded>(), errors = events<Result>()
  const beginInterrupt = events<Result>(), endInterrupt = events<Result>()

  function schedule<T> (work: () => Promise<T>) {
    const task = pending.then(work)
    pending = task.then(() => {}, () => {})
    return task
  }
  function release (session: Session) {
    clearTimeout(session.timer)
    if (current === session) current = undefined
    if (microphone === session) microphone = undefined
    session.appState?.remove()
    session.unwatch?.()
    session.unwatchAccess?.()
    session.device?.release()
    session.device = undefined
  }
  function abort (session: Session, reason: unknown) {
    if (current !== session) return
    release(session)
    const message = reason instanceof Error ? reason.message : String(reason)
    session.reject?.(new Error(message))
    if (!disposed) errors.emit(failure('start', reason))
  }
  function arm (session: Session) {
    session.started = Date.now()
    session.timer = setTimeout(() => {
      if (session === current) void end().catch(() => {})
    }, session.remaining)
  }
  function begin (opts: Options, accept?: Session['accept'], reject?: Session['reject']) {
    const { duration = 60000, format = 'aac', audioSource = 'auto' } = opts
    if (disposed) throw new Error('application closed')
    if (microphone) throw new Error('microphone in use')
    if (!Number.isFinite(duration) || duration <= 0 || duration > 600000) throw new Error('invalid duration')
    if (!['aac', 'wav', 'PCM', 'mp3'].includes(format)) throw new Error('unsupported recording format')
    if (opts.sampleRate != null && ![8000, 11025, 12000, 16000, 22050, 24000, 32000, 44100, 48000].includes(opts.sampleRate)) {
      throw new Error('invalid sampleRate')
    }
    if (opts.numberOfChannels != null && ![1, 2].includes(opts.numberOfChannels)) throw new Error('invalid numberOfChannels')
    if (opts.encodeBitRate != null && (!Number.isSafeInteger(opts.encodeBitRate) || opts.encodeBitRate < 8000 ||
      opts.encodeBitRate > 320000)) throw new Error('invalid encodeBitRate')
    if (opts.frameSize != null && (!Number.isSafeInteger(opts.frameSize) || opts.frameSize <= 0 || opts.frameSize > 10240 ||
      !['mp3', 'PCM'].includes(format))) throw new Error('unsupported frameSize')
    if (AppState.currentState === 'background') throw new Error('application in background')
    if (format !== 'aac' && audioSource !== 'auto' && !(Platform.OS === 'android' && audioSource === 'mic')) throw new Error('unsupported audioSource for stream')
    const session: Session = { remaining: duration, accept, reject }
    current = microphone = session
    return schedule(async () => {
      const ensureActive = () => {
        if (disposed || current !== session || session.stopRequested) throw new Error('cancel')
      }
      try {
        ensureActive()
        session.appState = AppState.addEventListener('change', state => {
          if (state === 'background' && current === session && !session.stopRequested) void end().catch(() => {})
        })
        if (access) {
          await access.request('scope.record', 'RecorderManager.start')
          ensureActive()
          checkAccess(access, 'scope.record')
          session.unwatchAccess = access.subscribe('scope.record', allowed => {
            if (!allowed) abort(session, new Error('auth deny'))
          })
        }
        const { granted } = await requestRecordingPermissionsAsync()
        ensureActive()
        if (!granted) throw new Error('permission denied')
        await setAudioModeAsync({
          allowsRecording: true, playsInSilentMode: true, shouldPlayInBackground: false,
          interruptionMode: 'doNotMix', shouldRouteThroughEarpiece: false
        })
        ensureActive()
        session.unwatch = watch?.(phase => {
          if (!disposed && current === session) {
            if (phase === 'began') {
              void toggle(true)
              beginInterrupt.emit({ errMsg: 'onInterruptionBegin:ok' })
            } else endInterrupt.emit({ errMsg: 'onInterruptionEnd:ok' })
          }
        })
        const failed = (message: string) => { void schedule(async () => abort(session, new Error(message))) }
        if (format === 'aac') session.device = createAAC(opts, failed, ensureActive)
        else if (format === 'mp3' || opts.frameSize != null) session.device = createFrameCapture(opts, data => {
          if (current === session && !disposed) frame.emit(data)
        }, failed)
        else session.device = createStreamCapture(format === 'wav' ? 'wav' : 'pcm', opts.sampleRate ?? 44100, opts.numberOfChannels ?? 1)
        await session.device.start()
        ensureActive()
        arm(session)
        start.emit({ errMsg: 'start:ok' })
      } catch (reason) { abort(session, reason) }
    })
  }
  function end () {
    const session = current
    if (session) session.stopRequested = true
    return schedule(async () => {
      if (!session || current !== session || !session.device) throw new Error('not recording')
      clearTimeout(session.timer)
      try {
        const result = await session.device.stop()
        if (disposed || current !== session) throw new Error('cancel')
        release(session)
        allowTemp(result.tempFilePath)
        session.accept?.(result)
        stop.emit(result)
        return {}
      } catch (reason) {
        abort(session, reason)
        throw reason
      }
    })
  }
  function toggle (paused: boolean) {
    const session = current
    return schedule(async () => {
      if (disposed || !session || session !== current || !session.device || session.stopRequested) return
      try {
        if (paused && session.started != null) {
          clearTimeout(session.timer)
          session.remaining = Math.max(0, session.remaining - (Date.now() - session.started))
          session.started = undefined
          await session.device.pause()
          pause.emit({ errMsg: 'pause:ok' })
        } else if (!paused && session.started == null) {
          await session.device.resume()
          arm(session)
          resume.emit({ errMsg: 'resume:ok' })
        }
      } catch (error) { abort(session, error) }
    })
  }
  const manager = {
    start (opts: Options = {}) {
      try { return begin(opts) } catch (reason) { errors.emit(failure('start', reason)) }
    },
    pause: () => toggle(true), resume: () => toggle(false),
    stop () {
      if (!current) { errors.emit({ errMsg: 'stop:fail not recording' }); return }
      return end().catch(() => {})
    },
    onFrameRecorded: frame.on, onStop: stop.on, onStart: start.on, onPause: pause.on, onResume: resume.on, onError: errors.on,
    onInterruptionBegin: beginInterrupt.on, onInterruptionEnd: endInterrupt.on
  }
  return {
    api: {
      getRecorderManager: () => manager, getAvailableAudioSources: sources,
      startRecord: (opts: Taro.startRecord.Option = {}) => invoke('startRecord', opts, () =>
        new Promise<{ tempFilePath: string }>((resolve, reject) => {
          void begin({ duration: 60000 }, result => resolve({ tempFilePath: result.tempFilePath }), reject)
        })),
      stopRecord: (opts: Taro.stopRecord.Option = {}) => invoke('stopRecord', opts, end)
    },
    dispose () {
      disposed = true
      const session = current
      if (session) {
        clearTimeout(session.timer)
        session.reject?.(new Error('cancel'))
        if (!session.device) release(session)
        else void schedule(async () => {
          if (current !== session) return
          try { await session.device?.stop() } catch { /* interrupted */ } finally { release(session) }
        })
      }
      for (const signal of [start, stop, pause, resume, errors, beginInterrupt, endInterrupt, frame]) signal.close()
    }
  }
}

const standalone = createRecorder(path => files().allowTemp(path))
export const getRecorderManager = withHost('getRecorderManager', standalone.api.getRecorderManager)
export const startRecord = withHost('startRecord', standalone.api.startRecord)
export const stopRecord = withHost('stopRecord', standalone.api.stopRecord)
export const getAvailableAudioSources = withHost('getAvailableAudioSources', standalone.api.getAvailableAudioSources)
