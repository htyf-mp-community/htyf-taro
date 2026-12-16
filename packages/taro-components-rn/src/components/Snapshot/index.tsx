import * as React from 'react'
import { Image, type LayoutChangeEvent, PixelRatio, StyleSheet, View, type ViewStyle } from 'react-native'
import { useQueryNode } from '../../query'
import type { ClickableProps } from '../hooks/PropsType'
import useClickable from '../hooks/useClickable'
import { canvasFiles, graphics } from '../Canvas/surface'
import { SnapshotNode } from './capture'

type Props = ClickableProps & {
  id?: string
  testID?: string
  mode?: 'view' | 'picture'
  children?: React.ReactNode
  onLayout?: (event: LayoutChangeEvent) => void
}

// Keep positioning outside the captured subtree. The inner view owns its
// background, padding and children, while the frozen bitmap occupies the same box.
function split (style: Props['style']) {
  const position: ViewStyle = {}
  const content: ViewStyle = { flexGrow: 1, flexShrink: 1 }
  for (const [name, value] of Object.entries(StyleSheet.flatten(style) ?? {})) {
    const outer = /^(?:width|height|minWidth|maxWidth|minHeight|maxHeight|aspectRatio|margin.*|position|top|bottom|left|right|start|end|alignSelf|zIndex|flex|flexGrow|flexShrink|flexBasis|transform|display)$/.test(name)
    Object.assign(outer ? position : content, { [name]: value })
  }
  return { position, content }
}

export default function Snapshot (props: Props) {
  const { mode = 'view', children, id, testID, onLayout, ...touch } = props
  const source = React.useRef<View>(null)
  const node = React.useMemo(() => new SnapshotNode(() => {
    if (!source.current) throw new Error('snapshot view unavailable')
    return graphics().makeImageFromView(source)
  }, canvasFiles()), [id])
  const ref = useQueryNode<View>(props, undefined, node, node)
  const [size, setSize] = React.useState({ width: 0, height: 0 })
  const [picture, setPicture] = React.useState<string>()
  React.useLayoutEffect(() => {
    node.attach()
    return () => node.release()
  }, [node])
  React.useLayoutEffect(() => {
    setPicture(undefined)
    node.reset(size.width, size.height)
    if (mode !== 'picture' || !size.width || !size.height) return
    let active = true
    const frame = requestAnimationFrame(() => {
      void node.freeze().then(uri => { if (active) setPicture(uri) }, error => {
        if (active) console.warn('snapshot picture failed', error)
      })
    })
    return () => { active = false; cancelAnimationFrame(frame) }
  }, [node, mode, size.width, size.height])
  const { style, ...events } = useClickable({ ...touch, id })
  const { position, content } = split(style)
  const frozen = mode === 'picture' && picture
  return <View {...events} ref={ref} id={id} testID={testID} collapsable={false} style={position}>
    <View ref={source} collapsable={false} style={[content, frozen ? { opacity: 0 } : null]}
      pointerEvents={frozen ? 'none' : 'auto'} accessibilityElementsHidden={!!frozen}
      importantForAccessibility={frozen ? 'no-hide-descendants' : 'auto'}
      onLayout={event => {
        const { width, height } = event.nativeEvent.layout
        setSize({ width: PixelRatio.getPixelSizeForLayoutSize(width), height: PixelRatio.getPixelSizeForLayoutSize(height) })
        onLayout?.(event)
      }}>
      {children}
    </View>
    {frozen ? <View style={StyleSheet.absoluteFill} pointerEvents='none'>
      <Image source={{ uri: picture }} style={StyleSheet.absoluteFill} resizeMode='stretch' />
    </View> : null}
  </View>
}
