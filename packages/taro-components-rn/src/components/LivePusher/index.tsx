import React, { Component, createRef } from 'react'
import { View, type StyleProp, type ViewStyle } from 'react-native'
import type { LivePusherProps } from '@tarojs/components/types/LivePusher'
import type { PusherHandle } from '../../mediaWindows'
import { QueryContext } from '../../query'
import { dispatchTouch, getWxAppEvent } from '../hooks/useClickable'

type Props = Omit<LivePusherProps, 'style'> & { style?: StyleProp<ViewStyle> }
type Native = Pick<PusherHandle, 'command'>
type Host = React.ComponentType<React.RefAttributes<Native> & {
  onStatus(code: number): void
  onStats(info: object): void
  onFailure(code: number, message: string): void
} & Pick<Props, 'url' | 'mode' | 'orientation' | 'devicePosition' | 'aspect' | 'videoWidth' | 'videoHeight' |
  'fps' | 'maxBitrate' | 'audioQuality' | 'enableCamera' | 'enableMic' | 'muted' | 'enableAns' | 'autoFocus' |
  'localMirror' | 'remoteMirror'>>

class Publisher extends Component<Props> implements PusherHandle {
  static contextType = QueryContext
  private host = (globalThis as { __DGZ_GLOBAL_CURRENT_MP_CLIENT__?: { miniProgramLivePusher?: Host } })
    .__DGZ_GLOBAL_CURRENT_MP_CLIENT__?.miniProgramLivePusher
  private native = createRef<Native>()
  private shown = true
  private active = false
  private unregister?: () => void
  private get players () { return (this.context as React.ContextType<typeof QueryContext>)?.players }

  componentDidMount () {
    this.active = true
    this.unregister = this.players?.registerPusher(this)
    if (this.props.autopush) this.autoStart()
  }

  componentDidUpdate (previous: Props) {
    if (previous.autopush === this.props.autopush) return
    if (this.props.autopush) this.autoStart()
    else this.stop()
  }

  componentWillUnmount () {
    this.active = false
    this.stop()
    this.unregister?.()
  }

  private autoStart () {
    // Wait for all sibling components to register before claiming the camera.
    void Promise.resolve().then(async () => {
      if (!this.active || !this.shown || !this.props.autopush) return
      try { await this.command('start') } catch (error) {
        if (this.active && this.shown && (error as Error).message !== 'cancel' && !this.reported) {
          this.failure(-1307, 'unable to start')
        }
      }
    })
  }

  private stop () { void this.native.current?.command('stop').catch(() => {}) }

  visible (shown: boolean) {
    this.shown = shown
    if (!shown) this.stop()
  }

  private reported = false
  async command (name: string, value?: number) {
    if (!this.active || !this.shown || !this.native.current) throw Error('live-pusher unavailable')
    if (this.players?.publisher() !== this) throw Error('inactive page')
    this.reported = false
    return this.native.current.command(name, value)
  }

  private emit (name: string, callback: Function | undefined, detail: object) {
    if (callback && this.active && this.shown) dispatchTouch(callback, { ...getWxAppEvent(undefined, this.props, name), detail })
  }

  private status = (code: number) => this.emit('statechange', this.props.onStateChange, { code })
  private failure = (code: number, message: string) => {
    this.reported = true
    this.status(code)
    this.emit('error', this.props.onError, { errCode: code, errMsg: 'live-pusher:fail ' + message })
  }

  render () {
    const HostView = this.host
    const p = this.props
    return <View nativeID={p.id} style={[{ width: 225, height: 300, backgroundColor: 'black' }, p.style]}>
      {HostView && <HostView ref={this.native} url={p.url} mode={p.mode} orientation={p.orientation}
        devicePosition={p.devicePosition} videoWidth={p.videoWidth} videoHeight={p.videoHeight}
        fps={p.fps} aspect={p.aspect} maxBitrate={p.maxBitrate} audioQuality={p.audioQuality}
        autoFocus={p.autoFocus} enableCamera={p.enableCamera} muted={p.muted} enableMic={p.enableMic}
        enableAns={p.enableAns} localMirror={p.localMirror} remoteMirror={p.remoteMirror ?? p.mirror}
        onStatus={this.status} onFailure={this.failure}
        onStats={info => this.emit('netstatus', p.onNetStatus, { info })} />}
    </View>
  }
}

export default function LivePusher (props: Props) {
  const { ref: _ref, ...p } = props
  // Unmount before changing destinations or encoder settings. A pending grant
  // for one endpoint must never approve publishing to another address.
  const key = JSON.stringify([p.url, p.mode, p.devicePosition, p.orientation, p.aspect, p.videoWidth, p.videoHeight,
    p.maxBitrate, p.fps, p.audioQuality, p.enableCamera, p.autoFocus])
  return <Publisher key={key} {...p} />
}
