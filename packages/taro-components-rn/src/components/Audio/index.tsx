import * as React from 'react'
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio'
import { Image, Pressable, Text, View, type ViewProps } from 'react-native'
import { datasetOf, QueryContext, useQueryNode } from '../../query'

type AudioEvent = { type: string, timeStamp: number, detail: Record<string, number>,
  target: { id: string, dataset: Record<string, unknown> }, currentTarget: AudioEvent['target'] }
type Callback = (event: AudioEvent) => void
interface Props extends ViewProps {
  src?: string
  loop?: boolean
  muted?: boolean
  controls?: boolean
  poster?: string
  name?: string
  author?: string
  onPlay?: Callback
  onPause?: Callback
  onEnded?: Callback
  onTimeUpdate?: Callback
  onError?: Callback
}

export default function Audio (props: Props) {
  const { id = '', src, loop = false, muted = false, controls = false, poster, name, author,
    onPlay, onPause, onEnded, onTimeUpdate, onError, ...view } = props
  const ref = useQueryNode<View>(props)
  const scope = React.useContext(QueryContext)
  const player = useAudioPlayer(src || null, { updateInterval: 250 })
  const status = useAudioPlayerStatus(player)
  const previous = React.useRef<typeof status | null>(null)
  const target = { id, dataset: datasetOf(props) }
  const emit = (callback: Callback | undefined, type: string, detail = {}) => {
    callback?.({ type, detail, target, currentTarget: target, timeStamp: Date.now() })
  }

  React.useEffect(() => { player.loop = loop; player.muted = muted }, [player, loop, muted])
  React.useLayoutEffect(() => {
    if (!scope || !id) return
    return scope.registerAudio(id, {
      play: () => player.play(), pause: () => player.pause(), setSrc: value => player.replace(value),
      seek: seconds => { void player.seekTo(seconds).catch(() => emit(onError, 'error', { errMsg: 3 })) }
    })
  }, [scope, id, player, onError])

  React.useEffect(() => {
    const last = previous.current
    previous.current = status
    const { playing, didJustFinish, currentTime, duration, playbackState } = status
    if (playbackState === 'error' && last?.playbackState !== 'error') emit(onError, 'error', { errMsg: 4 })
    if (didJustFinish && !last?.didJustFinish) emit(onEnded, 'ended')
    else if (playing && !last?.playing) emit(onPlay, 'play')
    else if (!playing && last?.playing) emit(onPause, 'pause')
    if (status.isLoaded && currentTime !== last?.currentTime) emit(onTimeUpdate, 'timeupdate', { currentTime, duration })
  }, [status])

  return <View {...view} id={id} ref={ref}>
    {controls && <Pressable accessibilityRole='button' accessibilityLabel={status.playing ? '暂停' : '播放'}
      onPress={() => status.playing ? player.pause() : player.play()}
      style={{ flexDirection: 'row', alignItems: 'center', padding: 12, gap: 10 }}>
      {poster && <Image source={{ uri: poster }} style={{ width: 44, height: 44 }} />}
      <Text>{status.playing ? 'Ⅱ' : '▶'}</Text>
      <View style={{ flexShrink: 1 }}><Text numberOfLines={1}>{name ?? '音频'}</Text>
        {author && <Text numberOfLines={1} style={{ color: '#666' }}>{author}</Text>}</View>
    </Pressable>}
  </View>
}
