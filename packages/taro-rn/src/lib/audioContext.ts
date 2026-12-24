import { createAudioPlayer, setAudioModeAsync, type AudioPlayer, type AudioStatus } from 'expo-audio'
import { events } from '../utils/task'
import { invoke } from '../utils/result'

type Settings = Pick<Taro.setInnerAudioOption.Option, 'obeyMuteSwitch' | 'mixWithOther'>
type Result = Partial<TaroGeneral.CallbackResult>
type Resolve = (source: string) => string

function playbackMode (settings: Settings) {
  return setAudioModeAsync({
    allowsRecording: false, shouldPlayInBackground: false, shouldRouteThroughEarpiece: false,
    interruptionMode: settings.mixWithOther ? 'mixWithOthers' : 'doNotMix',
    playsInSilentMode: settings.obeyMuteSwitch === false
  })
}

function audioContext (settings: Settings, resolve: Resolve, release: () => void) {
  const play = events<Result>(), pause = events<Result>(), stop = events<Result>(), ended = events<Result>()
  const canplay = events<Result>(), waiting = events<Result>(), time = events<Result>()
  const seeking = events<Result>(), seeked = events<Result>(), errors = events<Taro.InnerAudioContext.onErrorDetail>()
  let player: AudioPlayer | undefined, subscription: { remove(): void } | undefined
  let disposed = false, loaded = false, playing = false, buffering = false, restart = true
  let source = '', volume = 1, rate = 1, loop = false, muted = true, generation = 0
  let position = 0, duration = 0, buffered = 0
  let seekGeneration = 0, stopped = false

  function closePlayer () {
    ++generation
    ++seekGeneration
    stopped = false
    subscription?.remove()
    subscription = undefined
    const old = player
    player = undefined
    old?.remove()
    loaded = playing = buffering = false
    restart = true
    position = duration = buffered = 0
  }
  function fail (cause: unknown, errCode = 10001) {
    if (!disposed) errors.emit({ errCode, errMsg: cause instanceof Error ? cause.message : String(cause) })
  }
  function update (status: AudioStatus) {
    // pause() and an in-flight seek can still deliver pre-stop positions.
    if (stopped) return
    if (status.error) {
      playing = false
      restart = true
      fail(status.error, /^https?:/.test(source) ? 10002 : 10003)
      return
    }
    if (status.isBuffering && !buffering) waiting.emit({})
    buffering = status.isBuffering
    if (!status.isLoaded) return
    duration = status.duration
    position = status.currentTime
    // Expo does not expose the network buffer end. Only report the known lower bound.
    buffered = /^https?:/.test(source) ? Math.max(buffered, position) : duration
    if (!loaded) { loaded = true; canplay.emit({}) }
    if (status.playing && !playing) { playing = true; play.emit({}) }
    if (!status.playing && playing && !buffering && !status.didJustFinish) {
      playing = false
      pause.emit({})
    }
    time.emit(status as AudioStatus & Result)
    if (status.didJustFinish && !loop && !restart) {
      restart = true
      playing = false
      ended.emit({})
    }
  }
  function prepare () {
    if (disposed) throw new Error('audio context destroyed')
    if (!source) throw new Error('missing src')
    if (player) return player
    const uri = /^https?:\/\//i.test(source) ? source : resolve(source)
    const current = createAudioPlayer({ uri }, { updateInterval: 100 })
    player = current
    current.volume = volume
    current.loop = loop
    current.playbackRate = rate
    subscription = current.addListener('playbackStatusUpdate', status => {
      if (player === current) update(status)
    })
    return current
  }
  async function start () {
    const ticket = ++generation
    try {
      const current = prepare()
      await playbackMode({ ...settings, obeyMuteSwitch: settings.obeyMuteSwitch ?? muted })
      if (ticket !== generation) return
      if (restart && (stopped || api.startTime || position)) await current.seekTo(api.startTime)
      if (ticket !== generation) return
      stopped = false
      restart = false
      current.play()
    } catch (reason) {
      if (ticket === generation) fail(reason)
    }
  }
  const api: Taro.InnerAudioContext = {
    autoplay: false, startTime: 0,
    get src () { return source },
    set src (value) {
      if (disposed) return
      closePlayer()
      source = value
      if (!source) return
      if (api.autoplay) void start()
      else {
        try { prepare() } catch (cause) { fail(cause, 10003) }
      }
    },
    get duration () { return duration },
    get paused () { return !playing },
    get buffered () { return buffered },
    get currentTime () { return position },
    get loop () { return loop },
    set loop (value) { loop = value; if (player) player.loop = value },
    get volume () { return volume },
    set volume (value) {
      if (!Number.isFinite(value) || value < 0 || value > 1) { fail('invalid volume'); return }
      volume = value
      if (player) player.volume = value
    },
    get playbackRate () { return rate },
    set playbackRate (value) {
      if (!Number.isFinite(value) || value < 0.5 || value > 2) { fail('invalid playbackRate'); return }
      rate = value
      if (player) player.playbackRate = value
    },
    get obeyMuteSwitch () { return settings.obeyMuteSwitch ?? muted },
    set obeyMuteSwitch (value) { muted = value },
    play () { void start() },
    pause () {
      ++generation
      try {
        player?.pause()
        if (playing) { playing = false; pause.emit({}) }
      } catch (reason) { fail(reason) }
    },
    stop () {
      const ticket = ++generation
      if (!player) return
      ++seekGeneration
      stopped = true
      playing = false
      restart = true
      position = 0
      try {
        player.pause()
        void player.seekTo(0).catch(reason => { if (ticket === generation) fail(reason) })
        stop.emit({})
      } catch (reason) { fail(reason) }
    },
    seek (value) {
      if (!Number.isFinite(value) || value < 0) return fail('invalid position')
      try {
        const current = prepare()
        const ticket = ++seekGeneration
        stopped = false
        restart = false
        seeking.emit({})
        if (ticket !== seekGeneration) return
        void current.seekTo(value).then(() => {
          if (ticket !== seekGeneration) return
          position = value
          seeked.emit({})
        }, reason => { if (ticket === seekGeneration) fail(reason) })
      } catch (reason) { fail(reason) }
    },
    destroy () {
      if (disposed) return
      disposed = true
      for (const listeners of [play, pause, stop, ended, canplay, waiting, time, seeking, seeked, errors]) listeners.close()
      closePlayer()
      release()
    },
    onCanplay: canplay.on, offCanplay: canplay.off, onPlay: play.on, offPlay: play.off,
    onPause: pause.on, offPause: pause.off, onStop: stop.on, offStop: stop.off,
    onEnded: ended.on, offEnded: ended.off, onTimeUpdate: time.on, offTimeUpdate: time.off,
    onWaiting: waiting.on, offWaiting: waiting.off, onError: errors.on, offError: errors.off,
    onSeeking: seeking.on, offSeeking: seeking.off, onSeeked: seeked.on, offSeeked: seeked.off
  }
  return api
}

export function createAudioSession (resolve: Resolve) {
  const settings: Settings = { mixWithOther: true }
  const players = new Set<Taro.InnerAudioContext>()
  let disposed = false
  let voice: { player: AudioPlayer, path: string, remove(): void } | undefined
  let ticket = 0

  function stopVoice () {
    ++ticket
    const old = voice
    voice = undefined
    old?.remove()
  }
  const api = {
    createInnerAudioContext (options?: Taro.createInnerAudioContext.Option) {
      if (disposed) throw new Error('createInnerAudioContext:fail application closed')
      if (options?.useWebAudioImplement) throw new Error('createInnerAudioContext:fail WebAudio unavailable')
      const context = audioContext(settings, resolve, () => players.delete(context))
      players.add(context)
      return context
    },
    setInnerAudioOption: (opts: Taro.setInnerAudioOption.Option) => invoke('setInnerAudioOption', opts, async () => {
      const next = { ...settings }
      for (const key of ['mixWithOther', 'obeyMuteSwitch'] as const) {
        if (opts[key] === undefined) continue
        if (typeof opts[key] !== 'boolean') throw new Error('invalid ' + key)
        next[key] = opts[key]
      }
      await playbackMode(next)
      Object.assign(settings, next)
      return {}
    }),
    playVoice: (opts: Taro.playVoice.Option) => invoke('playVoice', opts, async () => {
      const { filePath, duration } = opts
      if (duration != null && (!Number.isFinite(duration) || duration <= 0)) throw new Error('invalid duration')
      const uri = resolve(filePath)
      const resume = voice?.path === uri && !voice.player.playing
      if (!resume) stopVoice()
      const request = ++ticket
      await playbackMode(settings)
      if (disposed || request !== ticket) throw new Error('cancel')
      if (!voice) {
        const player = createAudioPlayer({ uri }, { updateInterval: 100 })
        const sub = player.addListener('playbackStatusUpdate', status => {
          if (player !== voice?.player) return
          if (status.error || status.didJustFinish || (duration != null && status.currentTime >= duration)) stopVoice()
        })
        voice = { path: uri, player, remove: () => { sub.remove(); player.remove() } }
      }
      try { voice.player.play() } catch (reason) { stopVoice(); throw reason }
      return {}
    }),
    pauseVoice: (opts: Taro.pauseVoice.Option = {}) => invoke('pauseVoice', opts, () => {
      ++ticket
      voice?.player.pause()
      return {}
    }),
    stopVoice: (opts: Taro.stopVoice.Option = {}) => invoke('stopVoice', opts, () => { stopVoice(); return {} })
  }
  return {
    api,
    interrupt () {
      ++ticket
      try { voice?.player.pause() } catch { stopVoice() }
      for (const player of players) player.pause()
    },
    dispose () {
      disposed = true
      stopVoice()
      for (const player of players) player.destroy()
    }
  }
}
