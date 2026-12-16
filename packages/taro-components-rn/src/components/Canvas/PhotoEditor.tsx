import * as React from 'react'
import type { CanvasRef } from '@shopify/react-native-skia'
import {
  type GestureResponderEvent, PixelRatio, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions
} from 'react-native'
import { graphics } from './surface'
import { cropBox, cropScales, movePhoto, original, sourcePoint, type Edit, type Photo, type Point } from './photo'

interface Props {
  photo: Photo
  cancel(): void
  confirm(edit: Edit): void
  fail(error: unknown): void
}

type Touch = { point: Point, span: number }
type Gesture = {
  base: Edit, before: Edit, start: Touch, pen?: { points: Point[], color: string, width: number }
}

function touch (event: GestureResponderEvent, width: number, height: number): Touch {
  const [a = event.nativeEvent, b] = event.nativeEvent.touches
  const point = { x: a.locationX / width, y: a.locationY / height }
  if (!b) return { point, span: 0 }
  const span = Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY)
  return { point: { x: (point.x + b.locationX / width) / 2, y: (point.y + b.locationY / height) / 2 }, span }
}

function Tool ({ title, press, selected, disabled }: {
  title: string, press: () => void, selected?: boolean, disabled?: boolean
}) {
  return <Pressable onPress={press} disabled={disabled} accessibilityRole='button' accessibilityLabel={title}
    accessibilityState={{ selected, disabled }} style={({ pressed }) => [
      styles.tool, selected && styles.selected, pressed && styles.pressed
    ]}>
    <Text style={[styles.text, disabled && styles.muted]}>{title}</Text>
  </Pressable>
}

const middle = { x: 0.5, y: 0.5 }
const colors = ['#ff5353', '#ffce50', '#49db98', '#4599ff', '#ffffff', '#17191d']
const names = ['红', '黄', '绿', '蓝', '白', '黑']

export default function PhotoEditor ({ photo, cancel, confirm, fail }: Props) {
  const { width: screenWidth, height: screenHeight } = useWindowDimensions()
  const horizontal = screenWidth > screenHeight
  const editing = !photo.ratio
  const [edit, setEdit] = React.useState(() => original(photo.ratio))
  const current = React.useRef(edit)
  const history = React.useRef<Edit[]>([])
  const gesture = React.useRef<Gesture | undefined>(undefined)
  const [pen, setPen] = React.useState(false)
  const [color, setColor] = React.useState(colors[0])
  const [bounds, setBounds] = React.useState({ width: 0, height: 0 })
  const [frame, setFrame] = React.useState<ReturnType<Photo['render']>>()
  const preview = React.useRef<CanvasRef>(null)
  const box = cropBox(photo.size, edit)
  const scale = Math.min(bounds.width / box.width, bounds.height / box.height)
  const width = box.width * scale
  const height = box.height * scale
  const { Canvas, Image } = graphics()
  React.useLayoutEffect(() => {
    if (!width || !height) return
    function drawFrame () {
      // Bound preview cost independently from the saved image resolution.
      const dpr = Math.min(PixelRatio.get(), 1200 / Math.max(width, height))
      try {
        setFrame(photo.render({ width: Math.max(1, Math.round(width * dpr)),
          height: Math.max(1, Math.round(height * dpr)) }, edit))
      } catch (error) { fail(error) }
    }
    // Mount the native canvas with a populated scene. In particular an
    // Android TextureView can miss the first update when opened repeatedly.
    if (!preview.current) { drawFrame(); return }
    const id = requestAnimationFrame(drawFrame)
    return () => cancelAnimationFrame(id)
  }, [photo, edit, width, height, fail])
  React.useEffect(() => {
    if (!frame) return
    const id = requestAnimationFrame(() => preview.current?.redraw())
    return () => cancelAnimationFrame(id)
  }, [!!frame, width, height])

  function apply (next: Edit, previous?: Edit) {
    if (previous && previous !== next) {
      history.current.push(previous)
      if (history.current.length > 40) history.current.shift()
    }
    current.current = next
    setEdit(next)
  }
  function change (next: Edit) {
    apply(next, current.current)
  }
  function begin (start: Touch, before = current.current) {
    const base = current.current
    const g: Gesture = { base, before, start }
    if (pen && !start.span) g.pen = { color, width: 4 / scale, points: [] }
    gesture.current = g
    if (g.pen) draw(g, start.point)
  }
  function draw (g: Gesture, point: Point) {
    if (!g.pen || g.pen.points.length >= 4096) return
    const p = sourcePoint(box, { x: point.x * box.width, y: point.y * box.height })
    const last = g.pen.points[g.pen.points.length - 1]
    if (last && Math.hypot(p.x - last.x, p.y - last.y) * scale < 1) return
    g.pen = { ...g.pen, points: g.pen.points.concat(p) }
    apply({ ...g.base, strokes: g.base.strokes.concat(g.pen) })
  }
  function move (event: GestureResponderEvent) {
    const g = gesture.current
    if (!g) return
    const next = touch(event, width, height)
    if (!!next.span !== !!g.start.span) return begin(next, g.before)
    if (g.pen) return draw(g, next.point)
    apply(movePhoto(photo.size, g.base, g.start.point, next.point, g.start.span ? next.span / g.start.span : 1))
  }
  function end (discard = false) {
    const g = gesture.current
    gesture.current = undefined
    if (!g) return
    if (discard) apply(g.before)
    else if (current.current !== g.before) {
      apply({ ...current.current }, g.before)
    }
  }
  function valid (next: Edit) {
    try { cropBox(photo.size, next); return true } catch { return false }
  }
  const rotated = { ...edit, center: middle, zoom: 1, turn: (edit.turn + 1) % 4 }
  const zoom = (factor: number) => change(movePhoto(photo.size, edit, middle, middle, factor))
  const title = editing ? '编辑图片' : '裁剪图片'
  return <View style={[styles.root, horizontal && styles.landscape]}>
    <View style={styles.header}>
      <Tool title='取消' press={cancel} />
      <Text style={styles.title}>{title}</Text>
      <Tool title='完成' selected press={() => confirm(current.current)} />
    </View>
    <View style={styles.area} onLayout={e => setBounds(e.nativeEvent.layout)}>
      {width > 0 && height > 0 && <View style={{ width, height, overflow: 'hidden' }}
        onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true}
        onResponderGrant={e => begin(touch(e, width, height))}
        onResponderMove={move} onResponderRelease={() => end()} onResponderTerminate={() => end(true)}
        onResponderTerminationRequest={() => false}>
        <View style={StyleSheet.absoluteFill} pointerEvents='none'>
          {frame && <Canvas ref={preview} style={StyleSheet.absoluteFill} colorSpace='srgb'>
            <Image image={frame} x={0} y={0} width={width} height={height} fit='fill' />
          </Canvas>}
          {!pen && [1, 2].map(n => <React.Fragment key={n}>
            <View style={[styles.guide, { left: n * width / 3, width: 1, height }]} />
            <View style={[styles.guide, { top: n * height / 3, height: 1, width }]} />
          </React.Fragment>)}
          <View style={styles.border} />
        </View>
      </View>}
    </View>
    <Text style={styles.hint}>{box.width} × {box.height}　{pen ? '拖动涂鸦' : '拖动调整位置'} · 双指缩放</Text>
    {editing && <View style={styles.row}>
      <Tool title={pen ? '调整' : '画笔'} selected={pen} press={() => setPen(!pen)} />
      {pen ? colors.map((fill, i) => <Pressable key={fill} accessibilityLabel={names[i] + '色画笔'}
        accessibilityRole='button' hitSlop={5} onPress={() => setColor(fill)}
        style={[styles.dot, { backgroundColor: fill, borderColor: fill === color ? '#6fefce' : '#777' }]} />)
        : <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <Tool title='原图' selected={!edit.ratio}
            press={() => change({ ...edit, ratio: undefined, zoom: 1, center: middle })} />
          {cropScales.map(ratio => {
            const next = { ...edit, ratio, zoom: 1, center: middle }
            return <Tool key={ratio} title={ratio} selected={edit.ratio === ratio}
              disabled={!valid(next)} press={() => change(next)} />
          })}
        </ScrollView>}
    </View>}
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tools}
      contentContainerStyle={[styles.row, { flexGrow: 1 }]}>
      <Tool title='缩小' disabled={edit.zoom <= 1} press={() => zoom(0.8)} />
      <Tool title='放大' disabled={edit.zoom >= 12} press={() => zoom(1.25)} />
      <Tool title='旋转' disabled={!valid(rotated)} press={() => change(rotated)} />
      <Tool title='镜像' press={() => change({ ...edit, mirror: !edit.mirror, center: { ...edit.center, x: 1 - edit.center.x } })} />
      <Tool title='撤销' disabled={!history.current.length} press={() => apply(history.current.pop()!)} />
      <Tool title='重置' press={() => change(original(photo.ratio))} />
    </ScrollView>
  </View>
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#101316', paddingTop: 54, paddingBottom: 32, paddingHorizontal: 10 },
  landscape: { paddingTop: 8, paddingBottom: 8, paddingHorizontal: 44 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 8 },
  title: { color: '#fff', fontSize: 17, fontWeight: '600' },
  text: { color: '#f7f8f9', fontSize: 15, fontWeight: '500' },
  muted: { color: '#85888c' },
  tool: { minHeight: 42, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 9, borderRadius: 8 },
  selected: { backgroundColor: '#087b5f' },
  pressed: { backgroundColor: '#454b51' },
  area: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  border: { position: 'absolute', top: 0, right: 0, left: 0, bottom: 0, borderColor: '#ffffffd4', borderWidth: 1 },
  guide: { position: 'absolute', backgroundColor: '#ffffff7a' },
  hint: { color: '#c7cbce', textAlign: 'center', fontSize: 13, marginVertical: 12 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-evenly', paddingVertical: 3 },
  tools: { flexGrow: 0, minHeight: 48 },
  dot: { height: 29, width: 29, borderRadius: 15, borderWidth: 3 }
})
