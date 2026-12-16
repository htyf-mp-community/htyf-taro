import * as React from 'react'
import { PanResponder, View, type ViewProps } from 'react-native'
import type { DraggableSheetProps } from '@tarojs/components/types/DraggableSheet'

import { QueryContext, useQueryNode } from '../../query'
import { easing } from '../hooks/animation'
import { SheetScroll, type SheetList } from './context'

type Options = { size?: number, pixels?: number, animated?: boolean, duration?: number, easingFunction?: string }
type Update = (event: { pixels: number, size: number }) => void
type Props = ViewProps & Pick<DraggableSheetProps, 'initialChildSize' | 'minChildSize' | 'maxChildSize' | 'snap' | 'snapSizes'> & {
  className?: string
  onSizeUpdateWorklet?: string | Update
  onSizeUpdate?: Update
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))
const ratio = (value: number | undefined, fallback: number) =>
  Number.isFinite(value) ? clamp(value!, 0, 1) : fallback

export function snapTarget (size: number, velocity: number, min: number, max: number, sizes: number[]) {
  const points = [min, ...sizes.filter(x => Number.isFinite(x) && x > min && x < max), max].sort((a, b) => a - b)
  if (velocity < -0.5) return points.find(n => n > size) ?? max
  if (velocity > 0.5) return points.reverse().find(n => n < size) ?? min
  return points.reduce((nearest, n) => Math.abs(n - size) < Math.abs(nearest - size) ? n : nearest)
}

export default function DraggableSheet (props: Props) {
  const {
    initialChildSize, minChildSize, maxChildSize, snap = false, snapSizes = [],
    onSizeUpdateWorklet, onSizeUpdate, onLayout, children, style, ...view
  } = props
  const min = ratio(minChildSize, 0.25)
  const max = Math.max(min, ratio(maxChildSize, 1))
  const [size, setSize] = React.useState(() => clamp(ratio(initialChildSize, 0.5), min, max))
  const [height, setHeight] = React.useState(0)
  const runtime = React.useRef<{
    live: boolean, current: number, start: number, height: number, pending?: Options,
    frame?: number, list?: SheetList, scrolling?: boolean
  }>({ live: true, current: size, start: size, height: 0 }).current

  function stop () {
    if (runtime.frame != null) cancelAnimationFrame(runtime.frame)
    runtime.frame = undefined
    runtime.pending = undefined
  }
  function update (value: number) {
    const next = clamp(value, min, max)
    if (runtime.live && next !== runtime.current) {
      runtime.current = next
      setSize(next)
    }
  }
  function scrollTo (options: Options) {
    if (!runtime.live || !options) return
    const { size, pixels, animated = true, duration = 300, easingFunction = 'ease' } = options
    if (!Number.isFinite(size ?? pixels)) return
    stop()
    if (size == null && !runtime.height) {
      runtime.pending = { ...options }
      return
    }
    const target = clamp(size ?? pixels! / runtime.height, min, max)
    const from = runtime.current
    if (!animated || duration <= 0 || !Number.isFinite(duration) || from === target) return update(target)
    const started = Date.now()
    const ease = easing(easingFunction)
    const tick = () => {
      if (!runtime.live) return
      const t = clamp((Date.now() - started) / duration, 0, 1)
      update(t === 1 ? target : from + (target - from) * ease(t))
      runtime.frame = t < 1 ? requestAnimationFrame(tick) : undefined
    }
    runtime.frame = requestAnimationFrame(tick)
  }

  const controller = React.useRef({ scrollTo, update, snap, snapSizes, min, max })
  controller.current = { scrollTo, update, snap, snapSizes, min, max }
  const handle = React.useMemo(() => ({
    scrollTo: (options: Options) => controller.current.scrollTo(options)
  }), [])
  const queryRef = useQueryNode<View>(props, undefined, handle)
  React.useLayoutEffect(() => {
    runtime.live = true
    return () => { runtime.live = false; stop(); runtime.list = undefined }
  }, [])
  React.useLayoutEffect(() => {
    if (runtime.frame != null) stop()
    update(runtime.current)
  }, [min, max])
  const callback = React.useRef<Update | undefined>(undefined)
  const scope = React.useContext(QueryContext)
  callback.current = typeof onSizeUpdateWorklet === 'function' ? onSizeUpdateWorklet
    : onSizeUpdateWorklet && scope ? event => scope.invokePageMethod(onSizeUpdateWorklet, event) : onSizeUpdate
  React.useEffect(() => {
    if (height > 0) callback.current?.({ size, pixels: size * height })
  }, [size, height])

  const pan = React.useMemo(() => {
    const finish = (velocity: number) => {
      const scrolling = runtime.scrolling
      runtime.list?.endDrag?.()
      runtime.list = undefined
      runtime.scrolling = false
      if (scrolling) return
      const { snap, min, max, snapSizes, scrollTo } = controller.current
      if (snap) scrollTo({ size: snapTarget(runtime.current, velocity, min, max, snapSizes), duration: 200 })
    }
    return PanResponder.create({
      onStartShouldSetPanResponderCapture: () => { runtime.list = undefined; return false },
      onMoveShouldSetPanResponderCapture: (_, { dx, dy }) => {
        if (!runtime.height || Math.abs(dy) < 4 || Math.abs(dy) <= Math.abs(dx)) return false
        // At full height a linked list scrolls first. On a downward drag the
        // sheet may take over only once the list is back at its top edge.
        if (runtime.current === controller.current.max && runtime.list) {
          if (runtime.list.top() > 0) return false
          if (dy < 0 && runtime.list.dragFromTop) return true
        }
        return dy < 0 ? runtime.current < controller.current.max : runtime.current > controller.current.min
      },
      onPanResponderGrant: () => { stop(); runtime.start = runtime.current },
      onPanResponderMove: (_, { dy }) => {
        if (runtime.start === controller.current.max && runtime.list?.dragFromTop) {
          if (dy < 0) {
            runtime.scrolling = true
            controller.current.update(runtime.start)
            runtime.list.dragFromTop(-dy)
            return
          }
          if (runtime.scrolling) runtime.list.dragFromTop(0)
          runtime.scrolling = false
        }
        if (runtime.height) controller.current.update(runtime.start - dy / runtime.height)
      },
      onPanResponderRelease: (_, { vy }) => finish(vy),
      onPanResponderTerminate: () => finish(0)
    })
  }, [])
  const expanded = size >= max
  const association = React.useMemo(() => ({
    expanded,
    begin: (list: SheetList) => { runtime.list = list }
  }), [expanded])

  return <View {...view} ref={queryRef} collapsable={false} pointerEvents='box-none'
    style={[{ flex: 1, justifyContent: 'flex-end' }, style]}
    onLayout={event => {
      const next = event.nativeEvent.layout.height
      runtime.height = next
      setHeight(next)
      if (next > 0 && runtime.pending) scrollTo(runtime.pending)
      onLayout?.(event)
    }}>
    <View {...pan.panHandlers} style={{ height: (size * 100 + '%') as `${number}%`, overflow: 'hidden' }}>
      <SheetScroll.Provider value={association}>{children}</SheetScroll.Provider>
    </View>
  </View>
}
