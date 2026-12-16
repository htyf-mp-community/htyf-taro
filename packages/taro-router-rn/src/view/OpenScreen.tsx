import * as React from 'react'
import { Image, PanResponder, processColor, StyleSheet, View } from 'react-native'
import { containerFrame, localBox, type OpenBox, type OpenSource } from '../openContainer'

export const OpenReturn = React.createContext<((dispatch: () => void) => void) | null>(null)

function blend (from: string, to: string, t: number) {
  if (t <= 0 || from === to) return from
  if (t >= 1) return to
  const a = processColor(from), b = processColor(to)
  if (typeof a !== 'number' || typeof b !== 'number') return t < 0.5 ? from : to
  const channel = (shift: number) => ((a >>> shift) & 255) * (1 - t) + ((b >>> shift) & 255) * t
  return 'rgba(' + [16, 8, 0].map(n => Math.round(channel(n))).join(',') + ',' + channel(24) / 255 + ')'
}

type Geometry = { stage: OpenBox, card: OpenBox, image?: string }

async function prepare (view: View, source: OpenSource): Promise<Geometry | undefined> {
  const [bounds, stage] = await Promise.all([
    source.measure(),
    new Promise<OpenBox>(resolve => view.measureInWindow((left, top, width, height) =>
      resolve({ left, top, width, height })))
  ])
  if (!bounds) return
  const card = localBox(bounds, stage)
  if (!card) return
  const image = await source.picture(bounds).catch(() => undefined)
  return { stage, card, image }
}

type Props = {
  source: OpenSource
  navigation: { goBack(): void, isFocused(): boolean, addListener(name: string, fn: () => void): () => void }
  children: React.ReactNode
}

// The destination is the real stack screen. Give it its final layout once
// and scale its contents inside a growing clip, without remounting the page.
export default function OpenScreen ({ source, navigation, children }: Props) {
  const { options } = source
  const root = React.useRef<View>(null)
  const [geometry, setGeometry] = React.useState<Geometry>()
  const [progress, setProgress] = React.useState(0)
  const state = React.useRef({
    phase: 'ready', value: 0, request: 0, raf: undefined as number | undefined,
    timer: undefined as ReturnType<typeof setTimeout> | undefined
  }).current
  const stop = React.useCallback(() => {
    state.request++
    if (state.raf !== undefined) cancelAnimationFrame(state.raf)
    clearTimeout(state.timer)
    state.timer = state.raf = undefined
  }, [state])
  const reveal = React.useCallback(() => {
    stop()
    state.phase = 'open'
    state.value = 1
    setProgress(1)
  }, [state, stop])
  const animate = React.useCallback((close?: () => void) => {
    if (close ? state.phase === 'closing' : state.phase !== 'decoding') return
    stop()
    state.phase = close ? 'closing' : 'opening'
    const request = state.request
    const start = state.value
    const target = close ? 0 : 1
    const duration = Math.abs(target - start) * options.duration
    const began = Date.now()
    function tick () {
      if (request !== state.request) return
      const t = duration > 0 ? Math.min(1, Math.max(0, (Date.now() - began) / duration)) : 1
      state.value = start + (target - start) * t * t * (3 - 2 * t)
      setProgress(state.value)
      if (t < 1) state.raf = requestAnimationFrame(tick)
      else if (!close) state.phase = 'open'
      else if (navigation.isFocused()) close()
      else reveal()
    }
    tick()
  }, [options, state, navigation, stop, reveal])

  const layout = () => {
    const host = root.current
    if (!host || state.phase !== 'ready') return
    state.phase = 'measuring'
    const request = ++state.request
    state.timer = setTimeout(reveal, 1000)
    void prepare(host, source).then(result => {
      if (request !== state.request) return
      if (!result) return reveal()
      clearTimeout(state.timer)
      state.phase = 'decoding'
      setGeometry(result)
      if (!result.image) animate()
      else state.timer = setTimeout(() => animate(), 500)
    }, () => { if (request === state.request) reveal() })
  }

  const back = React.useCallback((dispatch: () => void) => {
    if (!navigation.isFocused()) return
    if (geometry) animate(dispatch)
    else { stop(); dispatch() }
  }, [geometry, animate, navigation, stop])

  React.useLayoutEffect(() => {
    const unsubscribe = navigation.addListener('blur', reveal)
    return () => { stop(); unsubscribe() }
  }, [navigation, reveal, stop])
  const pan = React.useMemo(() => {
    let edge = false
    return PanResponder.create({
      onStartShouldSetPanResponderCapture: event => {
        edge = event.nativeEvent.pageX < 26
        return false
      },
      onMoveShouldSetPanResponderCapture: (_, { dx, dy, numberActiveTouches }) =>
        edge && numberActiveTouches === 1 && dx > 14 && dx > Math.abs(dy),
      onPanResponderRelease: (_, { dx, vx }) => {
        if (dx > 64 || (dx > 18 && vx > 0.65)) navigation.goBack()
      }
    })
  }, [navigation])

  const frame = geometry && containerFrame(geometry.card, geometry.stage, options, progress)
  const moving = frame && progress < 1
  const backgroundColor = options.fadeThrough && frame
    ? (frame.closed > 0
        ? blend(options.closedColor, options.middleColor, frame.middle)
        : blend(options.middleColor, options.openColor, frame.open))
    : blend(options.closedColor, options.openColor, progress)
  const radius = frame?.radius ?? options.openRadius
  const shadow = frame?.elevation ?? options.openElevation
  const scale = moving ? frame.width / geometry.stage.width : 1
  const box = moving ? { left: frame.left, top: frame.top, width: frame.width, height: frame.height } : StyleSheet.absoluteFill
  const page = moving ? {
    width: geometry.stage.width, height: geometry.stage.height,
    left: (scale - 1) * geometry.stage.width / 2, top: (scale - 1) * geometry.stage.height / 2,
    transform: [{ scale }], opacity: frame.open
  } : StyleSheet.absoluteFill

  return <OpenReturn.Provider value={back}>
    <View ref={root} collapsable={false} style={{ flex: 1 }} onLayout={layout} {...pan.panHandlers}>
      <View testID='open-container-window' pointerEvents={progress < 1 ? 'none' : 'auto'}
        style={[{ position: 'absolute', opacity: progress === 0 ? 0 : 1, backgroundColor, borderRadius: radius,
          elevation: shadow, shadowRadius: shadow, shadowOpacity: shadow ? 0.2 : 0,
          shadowOffset: { width: 0, height: shadow / 2 } }, box]}>
        <View style={{ flex: 1, borderRadius: radius, overflow: 'hidden' }}>
          {geometry?.image && <Image resizeMode='contain' fadeDuration={0} accessible={false}
            style={[StyleSheet.absoluteFill, { opacity: frame.closed }]} source={{ uri: geometry.image }}
            onLoad={() => animate()} onError={() => animate()} />}
          <View style={[{ position: 'absolute' }, page]}>{children}</View>
        </View>
      </View>
    </View>
  </OpenReturn.Provider>
}
