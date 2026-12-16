import * as React from 'react'
import { Animated, Easing, PanResponder, Pressable, StyleSheet, View, useWindowDimensions,
  type StyleProp, type ViewStyle } from 'react-native'
import { QueryContext } from '../../query'
import { parseStyles } from '../../utils'
import { PanelElements } from '../ShareElement'
import { Elements } from '../ShareElement/registry'
import { prepareFlights, Shuttle, type Flight } from '../ShareElement/flight'
import type { EventName, PageContainerProps } from './PropsType'

type Props = PageContainerProps & {
  entering: boolean
  swipe: boolean
  emit: (name: EventName) => void
  onSwipe: () => void
  done: (enter: boolean) => void
}

function styles (value: Props['customStyle'], width: number): StyleProp<ViewStyle> {
  if (typeof value !== 'string') return value
  return Object.fromEntries(Object.entries(parseStyles(value)).map(([key, val]) => {
    const number = /^(-?(?:\d+\.?\d*|\.\d+))(rpx|px)?$/.exec(val)
    if (!number) return [key, val]
    return [key, Number(number[1]) * (number[2] === 'rpx' ? width / 750 : 1)]
  }))
}

export default function Container (props: Props) {
  const { entering, swipe, emit, done, position = 'bottom', overlay = true, round, closeOnSlideDown } = props
  const page = React.useContext(QueryContext)?.layers
  const panel = React.useMemo(() => new Elements(), [])
  const root = React.useRef<View>(null)
  const progress = React.useRef(new Animated.Value(0)).current
  const [ready, setReady] = React.useState(false)
  const [shown, setShown] = React.useState(false)
  const [images, setImages] = React.useState<Flight[]>([])
  const [flying, setFlying] = React.useState(false)
  const loaded = React.useRef<(item: Flight, ok: boolean) => void>(() => {})
  const latest = React.useRef(props)
  latest.current = props
  const { width, height } = useWindowDimensions()
  const pan = React.useMemo(() => {
    let start: { x: number, y: number } | undefined
    let multi = false
    return PanResponder.create({
      onStartShouldSetPanResponderCapture: event => {
        const { pageX: x, pageY: y, touches } = event.nativeEvent
        multi = touches.length > 1
        start = { x, y }
        return false
      },
      // Modal itself claims otherwise unhandled starts. Become the responder
      // before it, but let nested buttons and scrollable children win first.
      onStartShouldSetPanResponder: () => true,
      onPanResponderStart: (_, state) => { if (state.numberActiveTouches > 1) multi = true },
      onMoveShouldSetPanResponderCapture: (_, { dx, dy, x0, numberActiveTouches }) => {
        if (multi || numberActiveTouches !== 1) return false
        return Math.abs(dy) > Math.abs(dx) ? !!closeOnSlideDown && dy > 14 : (start?.x ?? x0) < 26 && dx > 14
      },
      onPanResponderRelease: (event, { dx, dy, x0, vx, vy }) => {
        if (multi) return
        const x = start ? event.nativeEvent.pageX - start.x : dx
        const y = start ? event.nativeEvent.pageY - start.y : dy
        const vertical = Math.abs(y) > Math.abs(x)
        if (vertical ? !closeOnSlideDown : (start?.x ?? x0) >= 26) return
        const distance = vertical ? y : x
        if (distance >= 72 || (distance > 22 && (vertical ? vy : vx) > 0.65)) latest.current.onSwipe()
      }
    })
  }, [closeOnSlideDown])

  React.useLayoutEffect(() => {
    if (!ready) return
    const duration = Math.max(0, Number.isFinite(latest.current.duration) ? latest.current.duration! : 300)
    let alive = true, started = false
    let raf: number | undefined
    let timer: ReturnType<typeof setTimeout> | undefined
    let active: Flight[] = []
    let animation: Animated.CompositeAnimation | undefined
    const clear = () => {
      if (timer !== undefined) clearTimeout(timer)
      if (raf !== undefined) cancelAnimationFrame(raf)
      loaded.current = () => {}
      active.forEach(item => item.hide(false))
      active = []
    }

    function start (items: Flight[]) {
      if (!alive || started) return
      started = true
      clear()
      active = items
      setImages(items)
      setFlying(items.length > 0)
      active.forEach(item => item.hide(true))
      setShown(true)
      emit(entering ? 'onEnter' : 'onLeave')
      let panelDone = false, flightDone = items.length === 0
      const finish = () => {
        if (!alive || !panelDone || !flightDone) return
        clear()
        setImages([])
        setFlying(false)
        done(entering)
      }
      const toValue = entering ? 1 : 0
      if (duration) {
        animation = Animated.timing(progress, {
          toValue, duration, easing: Easing.inOut(Easing.ease), useNativeDriver: true
        })
        animation.start(({ finished }) => { if (finished) { panelDone = true; finish() } })
      } else {
        progress.setValue(toValue)
        panelDone = true
        finish()
      }
      if (!items.length) return
      const time = Date.now()
      const pending = new Set(items)
      function tick () {
        if (!alive) return
        const elapsed = Date.now() - time
        for (const item of pending) {
          const t = Math.min(1, Math.max(0, elapsed / item.duration))
          item.draw(t)
          if (t === 1) pending.delete(item)
        }
        if (pending.size) raf = requestAnimationFrame(tick)
        else { flightDone = true; finish() }
      }
      tick()
    }

    // Measure the final panel layout while it is still transparent. Keep the
    // original content visible until every usable bitmap has finished decoding.
    if (!page || !page.pairs(panel).length || !root.current) start([])
    else {
      // The first Skia snapshot can initialize a native renderer. Give the
      // decoder its own deadline rather than sharing the capture timeout.
      timer = setTimeout(() => start([]), 1000)
      void prepareFlights(root.current, page, panel, entering, swipe).then(items => {
        if (!alive || started) return
        if (!items.length) return start([])
        const waiting = new Set(items)
        const successful: Flight[] = []
        clearTimeout(timer)
        timer = setTimeout(() => start(successful), 500)
        loaded.current = (item, ok) => {
          if (!waiting.delete(item)) return
          if (ok) successful.push(item)
          if (!waiting.size) start(successful)
        }
        setImages(items)
      }, () => start([]))
    }
    return () => {
      alive = false
      animation?.stop()
      clear()
    }
  }, [ready, entering, page, panel, swipe, progress, emit, done])

  const center = position === 'center'
  const right = position === 'right'
  const offset = progress.interpolate({ inputRange: [0, 1], outputRange: [right ? width : (position === 'top' ? -height : height), 0] })
  const radius = !round ? {} : position === 'bottom' ? { borderTopLeftRadius: 8, borderTopRightRadius: 8 }
    : position === 'top' ? { borderBottomLeftRadius: 8, borderBottomRightRadius: 8 } : { borderRadius: 8 }
  const motion = !shown ? {} : center ? { opacity: progress } :
    { transform: right ? [{ translateX: offset }] : [{ translateY: offset }] }
  return <View ref={root} collapsable={false} onLayout={() => setReady(true)} {...pan.panHandlers}
    style={{ flex: 1, opacity: shown ? 1 : 0, justifyContent: position === 'bottom' ? 'flex-end' : center ? 'center' : 'flex-start' }}>
    {overlay && <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.3)' },
      styles(props.overlayStyle, width), { opacity: progress }]}>
      <Pressable testID='page-container-overlay' style={StyleSheet.absoluteFill} onPress={() => emit('onClickOverlay')} />
    </Animated.View>}
    <Animated.View style={[{ width: '100%', backgroundColor: '#fff', overflow: 'hidden' },
      (center || right) && { height: '100%' }, radius, props.style, styles(props.customStyle, width), motion]}>
      <PanelElements.Provider value={panel}>{props.children}</PanelElements.Provider>
    </Animated.View>
    <View pointerEvents='none' style={[StyleSheet.absoluteFill, { opacity: flying ? 1 : 0 }]}>
      {images.map(item => <Shuttle key={String(entering) + ':' + item.key} flight={item}
        loaded={(flight, ok) => loaded.current(flight, ok)} />)}
    </View>
  </View>
}
