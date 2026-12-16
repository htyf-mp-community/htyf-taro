import * as React from 'react'
import type { SkImage } from '@shopify/react-native-skia'
import {
  Pressable, StyleSheet, View, type GestureResponderEvent, type LayoutChangeEvent, type NativeTouchEvent
} from 'react-native'
import { useQueryNode } from '../../query'
import { getWxAppEvent } from '../hooks/useClickable'
import type { ClickableProps, ClickableEventRet } from '../hooks/PropsType'
import { CanvasNode, canvasFiles, graphics } from './surface'

type Props = ClickableProps & {
  id?: string, canvasId?: string, type?: string, disableScroll?: boolean
  width?: string | number, height?: string | number, testID?: string
  onLayout?: (event: LayoutChangeEvent) => void
  onReady?: (event: ClickableEventRet) => void
  onError?: (event: ClickableEventRet) => void
  onTap?: (event: ClickableEventRet) => void
  onLongTap?: (event: ClickableEventRet) => void
}
function touch (event: GestureResponderEvent, props: Props, type: string) {
  const data = getWxAppEvent(event, props, type)
  const point = (item: NativeTouchEvent) => ({
    x: item.locationX, y: item.locationY, identifier: item.identifier,
    pageX: item.pageX, pageY: item.pageY, clientX: item.locationX, clientY: item.locationY
  })
  return { ...data, touches: (event.nativeEvent.touches ?? []).map(point),
    changedTouches: (event.nativeEvent.changedTouches ?? []).map(point) }
}
function size (value: unknown, fallback: number) {
  const n = Number(value)
  return Number.isFinite(n) && n >= 1 ? Math.round(n) : fallback
}

export default function Canvas (props: Props) {
  const { type, style, id, testID, width, height, disableScroll, onLayout, onReady } = props
  const legacy = !type
  const supported = legacy || type === '2d'
  const layout = StyleSheet.flatten(style)
  const node = React.useMemo(() => new CanvasNode(size(width ?? (legacy ? layout?.width : null), 300),
    size(height ?? (legacy ? layout?.height : null), 150), canvasFiles(), legacy), [id, props.canvasId, type])
  const ref = useQueryNode<View>(props, undefined, supported ? node : undefined)
  const [frame, setFrame] = React.useState<{ target: CanvasNode, image: SkImage }>()
  const [bounds, setBounds] = React.useState({ width: 0, height: 0 })
  const current = React.useRef(props)
  current.current = props
  const ready = React.useRef<CanvasNode | undefined>(undefined)
  React.useLayoutEffect(() => {
    const fail = (error: unknown) => current.current.onError?.({
      ...getWxAppEvent(undefined, current.current, 'error'),
      detail: { errMsg: 'canvas:fail ' + (error instanceof Error ? error.message : String(error)) }
    })
    if (!supported) { fail('unsupported canvas type ' + type); return }
    node.attach()
    let pending: number | undefined
    node.error = fail
    node.changed = () => {
      if (pending != null) return
      pending = node.requestAnimationFrame(() => {
        pending = undefined
        try { setFrame({ target: node, image: node.snapshot() }) } catch (error) { fail(error) }
      })
    }
    return () => node.release()
  }, [node])
  React.useLayoutEffect(() => {
    if (!supported || !bounds.width || !bounds.height) return
    try {
      if (legacy && (node.width !== bounds.width || node.height !== bounds.height)) node.resize(bounds.width, bounds.height)
      if (ready.current !== node) {
        ready.current = node
        onReady?.(getWxAppEvent(undefined, props, 'ready'))
      }
    } catch (error) { node.error?.(error) }
  }, [node, bounds])
  const { Canvas: SkiaCanvas, Image: SkiaImage } = graphics()
  const wantsTouch = !!(props.onTouchStart || props.onTouchMove || props.onTouchEnd || props.onTouchCancel || props.onLongTap)
  return <View id={id} testID={testID} ref={ref} collapsable={false}
    style={[{ width: size(width, 300), height: size(height, 150), overflow: 'hidden' }, style]}
    onLayout={event => {
      const { width, height } = event.nativeEvent.layout
      setBounds({ width: Math.round(width), height: Math.round(height) })
      onLayout?.(event)
    }}>
    {frame?.target === node && <SkiaCanvas style={StyleSheet.absoluteFill} pointerEvents='none'>
      <SkiaImage image={frame.image} x={0} y={0} width={bounds.width} height={bounds.height} fit='fill' />
    </SkiaCanvas>}
    <Pressable style={StyleSheet.absoluteFill} delayLongPress={500}
      cancelable={!(wantsTouch && disableScroll)}
      onTouchStart={event => props.onTouchStart?.(touch(event, props, 'touchstart'))}
      onTouchMove={event => props.onTouchMove?.(touch(event, props, 'touchmove'))}
      onTouchEnd={event => props.onTouchEnd?.(touch(event, props, 'touchend'))}
      onTouchCancel={event => props.onTouchCancel?.(touch(event, props, 'touchcancel'))}
      onPress={event => (props.onClick ?? props.onTap)?.(touch(event, props, 'tap'))}
      onLongPress={event => (props.onLongTap ?? props.onLongPress)?.(touch(event, props, 'longtap'))} />
  </View>
}
