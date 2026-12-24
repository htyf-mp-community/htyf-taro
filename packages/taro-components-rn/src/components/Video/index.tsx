/**
 * Video组件的样式参考了[uni-app](https://github.com/dcloudio/uni-app/tree/master/packages/uni-h5)的实现
 */

import { VideoProps } from '@tarojs/components/types/Video'
import type { EventSubscription } from 'expo-modules-core'
import {
  createVideoPlayer,
  VideoView,
  type VideoContentFit,
  type VideoPlayer,
} from 'expo-video'
import React, { Component, createRef } from 'react'
import { QueryContext } from '../../query'
import { ImageStyle, StatusBar, Text as NativeText, type ViewStyle } from 'react-native'

import { dispatchTouch, getWxAppEvent } from '../hooks/useClickable'
import Image from '../Image'
import Text from '../Text'
import View from '../View'
import { onFullscreenChangeEventDetail } from './PropsType'
import Styles from './style'
// import Danmu from './danmu'
// import Controls from './controls'
import { formatTime } from './utils'

const ObjectFit: Record<string, VideoContentFit> = {
  contain: 'contain',
  fill: 'fill',
  cover: 'cover',
}

export interface VideoHandle {
  play(): void
  pause(): void
  stop(): void
  seek(seconds: number): void
  playbackRate(rate: number): void
  fullScreen(enter: boolean, direction?: number): void
  statusBar(hidden: boolean): void
  background(enabled: boolean): void
  exitPictureInPicture(): Promise<void>
  sendDanmu(message: { text: string, color?: string }): void
}

interface Props extends VideoProps {
  onLoad: () => void
  // 兼容旧版本，可传入 style 对象
  style?: any
}

class _Video extends Component<Props, any> {
  /** @type {VideoProps} */
  static defaultProps: Props = {
    id: '',
    src: '',
    autoPauseIfNavigate: true,
    autoPauseIfOpenNative: true,
    autoplay: false,
    controls: true,
    danmuBtn: false,
    danmuList: [],
    enableDanmu: false,
    enablePlayGesture: false,
    enableProgressGesture: true,
    initialTime: 0,
    loop: false,
    muted: false,
    objectFit: 'contain',
    playBtnPosition: 'bottom',
    showCenterPlayBtn: true,
    showFullscreenBtn: true,
    showMuteBtn: false,
    showPlayBtn: true,
    showProgress: true,
    vslideGesture: false,
    vslideGestureInFullscreen: true,
    // eslint-disable-next-line @typescript-eslint/no-empty-function
    onLoad: () => {},
  }

  player: VideoPlayer | null = null
  static contextType = QueryContext
  private get queryScope () { return this.context as React.ContextType<typeof QueryContext> }
  private picture = false
  private onPicture = (value: boolean) => {
    if (!this.player || this.picture === value) return
    this.picture = value
    this.queryScope?.players.picture(this, value, () => {
      void this.videoViewRef.current?.stopPictureInPicture().catch(() => {})
    })
    const notify = value ? this.props.onEnterPictureInPicture : this.props.onLeavePictureInPicture
    notify?.({ detail: {} } as any)
  }
  private unregister?: () => void
  private statusEntry?: ReturnType<typeof StatusBar.pushStackEntry>
  private danmuTimer?: ReturnType<typeof setTimeout>
  videoViewRef = createRef<InstanceType<typeof VideoView>>()
  subscriptions: EventSubscription[] = []

  /** @type {number} */
  currentTime = 0

  progressDimentions = {
    left: 0,
    right: 0,
    width: 0,
  }

  isDraggingProgress: any
  duration: any
  toastVolumeRef: any
  toastVolumeBarRef: any
  toastProgressTitleRef: any
  toastProgressRef: any
  getControlsRef: (ref: any) => void
  getDanmuRef: (ref: any) => void
  getToastProgressRef: (ref: any) => void
  getToastProgressTitleRef: (ref: any) => void
  getToastVolumeRef: (ref: any) => void
  getToastVolumeBarRef: (ref: any) => void
  unbindTouchEvents: () => void

  constructor(props: Props) {
    super(props)
    const stateObj = this.props
    this.state = Object.assign(
      {
        duration: null,
        isPlaying: false,
        isFirst: true,
        enableDanmu: false,
        isFullScreen: false,
        isMute: false,
      },
      stateObj
    )
    this.createPlayer()
  }

  private bindController () {
    this.unregister?.()
    const player = this.player
    if (!player || !this.props.id) return
    this.unregister = this.queryScope?.registerVideo(this.props.id, {
      play: () => player.play(), pause: () => player.pause(),
      stop: () => { player.pause(); player.currentTime = 0 },
      seek: seconds => { player.currentTime = seconds },
      playbackRate: rate => { player.playbackRate = rate },
      fullScreen: (enter, direction) => enter ? this.requestFullScreen(direction) : this.exitFullScreen(),
      statusBar: hidden => hidden ? this.hideStatusBar() : this.showStatusBar(),
      background: enabled => { player.staysActiveInBackground = enabled },
      exitPictureInPicture: async () => {
        if (!this.videoViewRef.current) throw new Error('video unavailable')
        await this.videoViewRef.current.stopPictureInPicture()
      },
      sendDanmu: message => {
        clearTimeout(this.danmuTimer)
        this.setState({ message })
        this.danmuTimer = setTimeout(() => this.setState({ message: null }), 4000)
      }
    })
  }

  componentDidMount(): void {
    this.bindController()
    const player = this.player
    if (!player) return

    this.subscriptions = [
      player.addListener('sourceLoad', this.onSourceLoad),
      player.addListener('timeUpdate', this.onTimeUpdate),
      player.addListener('playingChange', this.onPlayingChange),
      player.addListener('playToEnd', this.onPlayToEnd),
      player.addListener('statusChange', this.onStatusChange),
    ]

    if (this.props.autoplay || this.state.shouldPlay) {
      player.play()
    }
  }

  componentDidUpdate(prevProps: Props): void {
    if (prevProps.id !== this.props.id) this.bindController()
    const player = this.player
    if (!player) return

    if (prevProps.src !== this.props.src && this.props.src) {
      player.replace({ uri: this.props.src })
    }

    if (prevProps.loop !== this.props.loop) {
      player.loop = !!this.props.loop
    }

    if (prevProps.muted !== this.props.muted) {
      player.muted = !!this.props.muted
    }

    // A time-update render must not undo a user pause or a context play command.
    if (prevProps.autoplay !== this.props.autoplay || prevProps.src !== this.props.src) {
      if (this.props.autoplay) player.play()
      else if (prevProps.autoplay) player.pause()
    }
  }

  componentWillUnmount(): void {
    this.fullscreenRequest++
    if (this.picture) this.queryScope?.players.picture(this, false)
    this.unregister?.()
    clearTimeout(this.danmuTimer)
    if (this.statusEntry) StatusBar.popStackEntry(this.statusEntry)
    this.subscriptions.forEach((subscription) => subscription.remove())
    this.subscriptions = []
    this.player?.release()
    this.player = null
  }

  createPlayer = (): void => {
    const { src, loop, muted, initialTime } = this.props
    const player = createVideoPlayer(src ? { uri: src } : null)
    player.loop = !!loop
    player.muted = !!muted
    player.timeUpdateEventInterval = 0.25

    if (initialTime) {
      player.currentTime = initialTime
    }

    this.player = player
  }

  buildPlaybackStatus = (player: VideoPlayer) => ({
    isLoaded: player.status === 'readyToPlay' || player.status === 'loading',
    isPlaying: player.playing,
    durationMillis: (player.duration || 0) * 1000,
    positionMillis: (player.currentTime || 0) * 1000,
    didJustFinish: false,
  })

  onSourceLoad = (): void => {
    const player = this.player
    if (!player) return

    const status = this.buildPlaybackStatus(player)
    this.setState({
      duration: status.durationMillis,
    })
    this.props.onLoad && this.props.onLoad()
    this.onLoadedMetaData(status)
  }

  onTimeUpdate = (): void => {
    const player = this.player
    if (!player) return
    this.onPlaybackStatusUpdate(this.buildPlaybackStatus(player))
  }

  onPlayingChange = (): void => {
    const player = this.player
    if (!player) return
    this.onPlaybackStatusUpdate(this.buildPlaybackStatus(player))
  }

  onPlayToEnd = (): void => {
    const player = this.player
    if (!player) return
    this.onPlaybackStatusUpdate({
      ...this.buildPlaybackStatus(player),
      didJustFinish: true,
    })
  }

  onStatusChange = ({ error }: { error?: unknown }): void => {
    if (error) {
      this.onError(String(error))
    }
  }

  // eslint-disable-next-line @typescript-eslint/explicit-module-boundary-types
  onEnded = (e: any): void => {
    this.setState({
      // isFirst: true,
      isEnded: true,
    })
    if (!this.props.loop) this.pause()
    this.props.onEnded && this.props.onEnded(e)
  }

  // eslint-disable-next-line @typescript-eslint/explicit-module-boundary-types
  onPlay = (e: any): void => {
    this.props.onPlay && this.props.onPlay(e)
    if (!this.state.isPlaying) {
      this.play()
    }
  }

  // eslint-disable-next-line @typescript-eslint/explicit-module-boundary-types
  onPause = (e: any): void => {
    this.props.onPause && this.props.onPause(e)
    if (this.state.isPlaying) {
      this.setState({
        isPlaying: false,
      })
    }
  }

  // eslint-disable-next-line @typescript-eslint/explicit-module-boundary-types
  onError = (e: string): void => {
    if (this.props.onError) {
      const error: any = Object.defineProperty({}, 'detail', {
        enumerable: true,
        value: { errMsg: e },
      })
      this.props.onError(error)
    }
  }

  clickPlayBtn = (): void => {
    const { isEnded } = this.state
    isEnded && this.seek(0)
    this.play()
  }

  play = (): void => {
    const { isEnded } = this.state
    isEnded && this.seek(0)
    this.player?.play()
    this.setState({
      shouldPlay: true,
      isPlaying: true,
      isFirst: false,
    })
  }

  pause = (): void => {
    this.player?.pause()
    this.setState({
      isPlaying: false,
      shouldPlay: false,
    })
  }

  stop = (): void => {
    this.pause()
    this.seek(0)
    this.setState({
      isPlaying: false,
    })
  }

  seek = (position: number): void => {
    if (this.player) {
      this.player.currentTime = position / 1000
    }
  }

  showStatusBar = (): void => {
    if (this.statusEntry) StatusBar.popStackEntry(this.statusEntry)
    this.statusEntry = StatusBar.pushStackEntry({ hidden: false })
  }

  hideStatusBar = (): void => {
    if (this.statusEntry) StatusBar.popStackEntry(this.statusEntry)
    this.statusEntry = StatusBar.pushStackEntry({ hidden: true })
  }

  private fullscreenRequest = 0

  private fullscreenOrientation () {
    const direction = this.state.requestedDirection ?? this.props.direction
    if (direction === 0) return 'portraitUp'
    if (direction === 90) return 'landscapeLeft'
    if (direction === -90) return 'landscapeRight'
    const size = this.player?.videoTrack?.size
    if (!size?.width || !size.height) return 'default'
    return size.width > size.height ? 'landscape' : 'portraitUp'
  }

  requestFullScreen = (direction?: number): void => {
    const request = ++this.fullscreenRequest
    // Submit orientation to the native view before issuing the enter command.
    this.setState({ requestedDirection: direction }, () => {
      if (request !== this.fullscreenRequest) return
      this.videoViewRef.current?.enterFullscreen().catch(() => {
        if (request === this.fullscreenRequest) this.setState({ requestedDirection: undefined })
      })
    })
  }

  exitFullScreen = (): void => {
    this.fullscreenRequest++
    this.videoViewRef.current?.exitFullscreen()
  }

  static getDerivedStateFromProps(nProps: VideoProps): VideoProps {
    return nProps
  }

  onLoadedMetaData = (status: ReturnType<_Video['buildPlaybackStatus']>): void => {
    const player = this.player
    const videoTrack = player?.videoTrack
    const naturalSize = videoTrack
      ? {
          width: videoTrack.size.width,
          height: videoTrack.size.height,
          orientation: videoTrack.size.width >= videoTrack.size.height ? 'landscape' : 'portrait',
        }
      : {}
    this.props.onLoadedMetaData?.({ detail: { ...naturalSize, ...status, duration: status.durationMillis / 1000 } } as any)
  }

  onFullscreenChange = (fullScreen: boolean, fullscreenUpdate: 0 | 1 | 2 | 3): void => {
    const player = this.player
    const status = player ? this.buildPlaybackStatus(player) : {}
    const detail: onFullscreenChangeEventDetail = {
      fullScreen,
      fullscreenUpdate,
      direction: this.fullscreenOrientation().startsWith('landscape') ? 'horizontal' : 'vertical',
      ...status,
    }
    if (this.state.isFullScreen !== fullScreen) {
      this.setState({
        isFullScreen: fullScreen,
        ...(!fullScreen && { requestedDirection: undefined }),
      }, () => {
        const change = this.props.onFullscreenChange ?? this.props.onFullScreenChange
        if (change) dispatchTouch(change, { ...getWxAppEvent(undefined, this.props, 'fullscreenchange'), detail })
      })
    }
  }

  onPlaybackStatusUpdate = (event: ReturnType<_Video['buildPlaybackStatus']>): void => {
    this.props.onTimeUpdate?.({ ...event, detail: {
      currentTime: event.positionMillis / 1000, duration: event.durationMillis / 1000
    } } as any)
    // @ts-ignore
    const { didJustFinish, isPlaying } = event
    if (didJustFinish) {
      this.onEnded(event)
    }

    if (isPlaying !== this.state.isPlaying) {
      this.setState(
        {
          isPlaying,
          isFirst: isPlaying ? false : this.state.isFirst
        },
        () => {
          isPlaying && this.onPlay(event)
          !isPlaying && !this.state.isFirst && this.onPause(event)
        }
      )
    }
  }

  render(): React.ReactNode {
    const {
      style,
      objectFit = 'contain',
      poster,
      controls,
      showCenterPlayBtn,
    } = this.props
    const { isFullScreen } = this.state
    const duration = formatTime(
      this.props.duration || this.state.duration || null
    )

    const showPlayBtn = showCenterPlayBtn !== false

    const videoNode = (
      <View
        style={[
          Styles['taro-video-container'],
          isFullScreen && Styles['taro-video-type-fullscreen'],
        ]}
      >
        {this.player ? (
          <VideoView
            ref={this.videoViewRef}
            player={this.player}
            style={Object.assign({ width: '100%', height: '100%' }, style) as Record<string, ViewStyle['width']>}
            contentFit={ObjectFit[objectFit] || 'contain'}
            nativeControls={controls}
            allowsPictureInPicture={!!this.props.pictureInPictureMode?.length}
            startsPictureInPictureAutomatically={!!this.props.pictureInPictureMode?.includes('push')}
            onPictureInPictureStart={() => this.onPicture(true)}
            onPictureInPictureStop={() => this.onPicture(false)}
            fullscreenOptions={{ enable: true, orientation: this.fullscreenOrientation() }}
            onFullscreenEnter={() => this.onFullscreenChange(true, 1)}
            onFullscreenExit={() => this.onFullscreenChange(false, 3)}
          />
        ) : null}
        {poster && this.state.isFirst && !this.state.isPlaying ? (
          <Image
            src={poster}
            mode={objectFit === 'cover' ? 'aspectFill' : objectFit === 'fill' ? 'scaleToFill' : 'aspectFit'}
            style={[
              {
                position: 'absolute',
                width: '100%',
                height: '100%',
                top: 0,
                right: 0,
                bottom: 0,
                left: 0,
              },
            ]}
          />
        ) : null}
        {showPlayBtn && !this.state.isPlaying && (
          <View style={Styles['taro-video-cover']}>
            <Image
              src={require('../../assets/video/play.png')}
              style={Styles['taro-video-cover-play-button'] as ImageStyle}
              onClick={this.clickPlayBtn}
            />
            <Text style={Styles['taro-video-cover-duration']}>{duration}</Text>
          </View>
        )}
        {this.state.message && <NativeText pointerEvents='none' style={{
          position: 'absolute', left: 12, right: 12, top: 20, color: this.state.message.color || '#fff',
          fontSize: 16, textShadowColor: '#000', textShadowRadius: 2
        }}>{this.state.message.text}</NativeText>}
        {this.props.children}
      </View>
    )
    return (
      <View style={[Styles['taro-video'], this.props.style as Record<string, unknown>]}>
        {videoNode}
      </View>
    )
  }
}

export default _Video
