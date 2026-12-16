import React, { Component, createRef } from 'react'
import { AppState, Pressable, Text, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native'
import type { LivePlayerProps } from '@tarojs/components/types/LivePlayer'
import type { LiveFrame, LiveHandle } from '../../mediaWindows'
import { QueryContext } from '../../query'
import RootPortal from '../RootPortal'
import { dispatchTouch, getWxAppEvent } from '../hooks/useClickable'

type Props = Omit<LivePlayerProps, 'style'> & { style?: StyleProp<ViewStyle> }
type Native = Pick<LiveHandle, 'snapshot'>
type Host = React.ComponentType<React.RefAttributes<Native> & {
  src: string, paused: boolean, muted: boolean, minCache: number
  onLoad(width: number, height: number): void
  onProgress(time: number): void
  onPlaying(): void
  onBuffering(): void
  onEnd(): void
  onError(): void
}>
type Mode = 'inline' | 'full' | 'picture'
type State = {
  running: boolean, paused: boolean, muted: boolean, display: Mode, direction: number
  width: number, height: number, ratio: number
}

function playerView () {
  const client = (globalThis as { __DGZ_GLOBAL_CURRENT_MP_CLIENT__?: { miniProgramLivePlayer?: Host } }).__DGZ_GLOBAL_CURRENT_MP_CLIENT__
  return client?.miniProgramLivePlayer
}

// Do not mount the native stream until play. Generations invalidate delayed
// native callbacks when the source changes, a portal moves, or play stops.
class Player extends Component<Props, State> implements LiveHandle {
  static contextType = QueryContext
  private get scope () { return (this.context as React.ContextType<typeof QueryContext>)?.players }
  private readonly host = playerView()
  private readonly view = createRef<Native>()
  private release?: () => void
  private app?: { remove(): void }
  private mounted = false
  private foreground = AppState.currentState !== 'background'
  private shown = true
  private automatic = false
  private generation = 0
  private playing = false
  private manualPause = false
  private mode: Mode = 'inline'
  private lastCode = 0
  private lastProgress = -1
  private size = ''
  state: State = {
    running: false, paused: false, muted: !!this.props.muted, display: 'inline', direction: 0,
    width: 0, height: 0, ratio: 0
  }

  private emit (name: string, callback: Function | undefined, detail: object) {
    if (callback && this.mounted) dispatchTouch(callback, { ...getWxAppEvent(undefined, this.props, name), detail })
  }

  private status (code: number) {
    if (code !== 2005 && this.lastCode === code) return
    this.lastCode = code
    this.emit('statechange', this.props.onStateChange, { code })
  }

  private failed (reason: string) {
    this.stop()
    this.status(-2301)
    this.emit('error', this.props.onError, { errMsg: 'live-player:fail ' + reason })
  }

  private validate () {
    if (!this.mounted || !this.host) throw Error('live-player unavailable')
    if (this.props.mode && this.props.mode !== 'live') throw Error('unsupported mode')
    if (this.props.soundMode && this.props.soundMode !== 'speaker') throw Error('unsupported sound mode')
    const { src, minCache = 1 } = this.props
    if (!src || !/^(?:https?|rtmps?):\/\/[^/?#\s]+(?:[/?#]|$)/i.test(src) || /[\0-\x20\\]/.test(src)) throw Error('invalid src')
    if (!Number.isFinite(minCache) || minCache < 0 || minCache > 60) throw Error('invalid minCache')
  }

  private autoStart () {
    if (!this.props.autoplay || !this.props.src) return
    try { this.play() } catch (error) { this.failed((error as Error).message) }
  }

  componentDidMount () {
    this.mounted = true
    this.release = this.scope?.register(this.props.id || '', this)
    this.app = AppState.addEventListener('change', state => {
      if (!this.mounted || state === 'inactive') return
      this.foreground = state === 'active'
      this.syncPause()
    })
    this.autoStart()
  }

  componentDidUpdate (old: Props) {
    if (old.id !== this.props.id) {
      this.release?.()
      this.release = this.scope?.register(this.props.id || '', this)
    }
    if (old.muted !== this.props.muted) this.setState({ muted: !!this.props.muted })
    if (old.autoplay !== this.props.autoplay) {
      if (this.props.autoplay) this.autoStart()
      else if (this.playing) this.pause()
    }
  }

  componentWillUnmount () {
    this.mounted = false
    this.generation++
    this.release?.()
    this.app?.remove()
    this.scope?.picture(this, false)
  }

  private shouldPause () {
    return this.manualPause || (!this.foreground && this.props.autoPauseIfOpenNative !== false) ||
      (!this.shown && this.mode !== 'picture' && this.props.autoPauseIfNavigate !== false)
  }

  private syncPause () {
    if (this.playing) this.setState({ paused: this.shouldPause() })
  }

  visible (value: boolean) {
    this.shown = value
    const policy = this.props.pictureInPictureMode
    if (!value && this.playing && !this.manualPause && policy?.includes('push') && this.mode === 'inline') {
      this.move('picture')
      this.automatic = true
    } else if (value && this.automatic) this.move('inline')
    else if (!value && this.mode === 'full') this.move('inline')
    this.syncPause()
  }

  play () {
    this.validate()
    if (this.playing) { this.resume(); return }
    this.generation++
    this.playing = true
    this.manualPause = false
    this.lastCode = 0
    this.lastProgress = -1
    this.size = ''
    this.setState({ running: true, paused: this.shouldPause(), ratio: 0 })
  }

  pause () {
    if (!this.playing) throw Error('not playing')
    this.manualPause = true
    this.syncPause()
  }

  resume () {
    if (!this.playing) throw Error('not playing')
    this.manualPause = false
    this.syncPause()
  }

  stop () {
    this.generation++
    this.playing = false
    this.move('inline')
    this.setState({ running: false, paused: false })
  }

  mute () { this.setState({ muted: true }) }

  private move (next: Mode, direction = 0) {
    const old = this.mode
    if (old === next) return
    this.mode = next
    this.automatic = false
    if ((old === 'inline') !== (next === 'inline')) this.generation++
    this.setState({ display: next, direction, width: 0, height: 0, paused: this.shouldPause() })
    if (old === 'picture' || next === 'picture') {
      this.scope?.picture(this, next === 'picture', () => this.picture(false))
      const entering = next === 'picture'
      this.emit(entering ? 'enterpictureinpicture' : 'leavepictureinpicture',
        entering ? this.props.onEnterPictureInPicture : this.props.onLeavePictureInPicture, {})
    }
    if (old === 'full' || next === 'full') {
      this.emit('fullscreenchange', this.props.onFullScreenChange, { fullScreen: next === 'full', direction })
    }
  }

  fullScreen (enter: boolean, direction = 0) {
    if (![0, 90, -90].includes(direction)) throw Error('invalid direction')
    if (enter && !this.playing) throw Error('not playing')
    if (enter || this.mode === 'full') this.move(enter ? 'full' : 'inline', direction)
  }

  picture (enter: boolean) {
    if (enter && !this.playing) throw Error('not playing')
    if (enter || this.mode === 'picture') this.move(enter ? 'picture' : 'inline')
  }

  async snapshot (quality: 'raw' | 'compressed'): Promise<LiveFrame> {
    const generation = this.generation
    if (!this.playing || !this.view.current) throw Error('not playing')
    const frame = await this.view.current.snapshot(quality)
    if (!this.mounted || generation !== this.generation) throw Error('player changed')
    return frame
  }

  private layout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout
    if (this.mounted && (width !== this.state.width || height !== this.state.height)) this.setState({ width, height })
  }

  private frame (): ViewStyle {
    const { width, height, ratio, display, direction } = this.state
    const rotation = display === 'full' ? direction : this.props.orientation === 'horizontal' ? 90 : 0
    let w = rotation ? height : width
    let h = rotation ? width : height
    if (!w || !h) return { width: '100%', height: '100%' }
    if (ratio) {
      if ((w / h > ratio) === (this.props.objectFit === 'fillCrop')) h = w / ratio
      else w = h * ratio
    }
    return { width: w, height: h, transform: [{ rotate: (-rotation) + 'deg' }] }
  }

  render () {
    const { display, paused, muted, running } = this.state
    const { src = '', minCache = 1 } = this.props
    const Host = this.host
    const token = this.generation
    const valid = () => this.mounted && this.playing && token === this.generation
    const overlay = display !== 'inline'
    const box: ViewStyle = display === 'full'
      ? { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }
      : display === 'picture'
        ? { position: 'absolute', bottom: 86, right: 12, width: 190, height: 112, borderRadius: 8 }
        : { width: '100%', height: '100%' }
    return <View style={[{ width: 300, height: 225, backgroundColor: 'black' }, this.props.style]} nativeID={this.props.id}>
      <RootPortal enable={overlay}>
        <View onLayout={this.layout} style={[box, { overflow: 'hidden', backgroundColor: 'black', alignItems: 'center', justifyContent: 'center' }]}>
          {running && Host && <View style={this.frame()}>
            <Host key={token} ref={this.view} src={src} minCache={minCache} muted={muted} paused={paused}
              onPlaying={() => { if (valid() && !this.shouldPause()) this.status(2004) }}
              onBuffering={() => { if (valid() && !this.shouldPause()) this.status(2007) }}
              onLoad={(width, height) => {
                if (!valid() || width <= 0 || height <= 0 || this.size === width + 'x' + height) return
                this.size = width + 'x' + height
                this.setState({ ratio: width / height })
                this.status(2009)
                this.emit('netstatus', this.props.onNetStatus, { info: { videoWidth: width, videoHeight: height } })
              }}
              onProgress={time => {
                const second = Math.floor(time / 1000)
                if (!valid() || this.shouldPause() || !Number.isFinite(second) || second < 0 || second === this.lastProgress) return
                this.lastProgress = second
                this.status(2005)
              }}
              onEnd={() => { if (valid()) { this.stop(); this.status(2006) } }}
              onError={() => { if (valid()) this.failed('playback failed') }} />
          </View>}
          {overlay && <Pressable accessibilityRole='button' onPress={() => this.move('inline')}
            style={{ position: 'absolute', right: 10, top: display === 'picture' ? 6 : 48, padding: 9, backgroundColor: '#181818bd', borderRadius: 6 }}>
            <Text style={{ color: '#fff' }}>{display === 'picture' ? '返回页面' : '退出全屏'}</Text>
          </Pressable>}
        </View>
      </RootPortal>
    </View>
  }
}

export default function LivePlayer (props: Props) {
  const { ref: _ref, ...attributes } = props
  // A different URL must never reach the old native player, even for one
  // commit between React rendering and componentDidUpdate.
  return <Player {...attributes} key={JSON.stringify([props.src, props.mode, props.soundMode, props.minCache])} />
}
