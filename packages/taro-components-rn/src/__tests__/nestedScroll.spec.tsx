import * as React from 'react'
import { act, fireEvent, render } from '@testing-library/react-native'
import { PanResponder, ScrollView as NativeScrollView, StyleSheet, View } from 'react-native'
import ScrollView from '../components/ScrollView'
import { NestedScrollBody, NestedScrollHeader } from '../components/ScrollView/NestedScroll'
import { createNestedMotion } from '../components/ScrollView/nestedMotion'
import { QueryContext, QueryScope } from '../query'

afterEach(() => {
  jest.restoreAllMocks()
  jest.useRealTimers()
})

function port (limit: number, offset = 0) {
  return { limit: () => limit, top: () => offset, move: jest.fn((top: number) => { offset = top }) }
}

it('transfers only the unused part of a move and reverses in the same gesture', () => {
  const outer = port(100, 25), inner = port(300)
  const drag = createNestedMotion(outer)
  drag.touch(inner)
  drag.grant()
  drag.move(-50)
  expect([outer.top(), inner.top()]).toEqual([75, 0])
  drag.move(-125)
  expect([outer.top(), inner.top()]).toEqual([100, 50])
  drag.move(-650)
  expect([outer.top(), inner.top()]).toEqual([100, 300])
  drag.move(-320)
  expect([outer.top(), inner.top()]).toEqual([70, 0])
  drag.move(5)
  expect([outer.top(), inner.top()]).toEqual([0, 0])
  drag.release(0)
})

it('continues across the seam after release, and interrupts momentum when the active child goes away', () => {
  jest.useFakeTimers()
  const outer = port(120), a = port(340), b = port(340)
  const drag = createNestedMotion(outer)
  drag.touch(a)
  drag.grant()
  drag.move(-95)
  drag.release(-1)
  drag.detach(b)
  jest.advanceTimersByTime(100)
  expect(outer.top()).toBe(120)
  expect(a.top()).toBeGreaterThan(15)
  const stopped = a.top()
  drag.detach(a)
  jest.advanceTimersByTime(1300)
  expect(a.top()).toBe(stopped)
  drag.touch(b)
  drag.grant()
  drag.move(-30)
  drag.release(1)
  jest.advanceTimersByTime(1300)
  expect([outer.top(), a.top(), b.top()]).toEqual([0, stopped, 0])
  expect(jest.getTimerCount()).toBe(0)
})

it('uses live bounds and commanded positions if the native scroll event is delayed', () => {
  jest.useFakeTimers()
  const outer = port(100), inner = port(140)
  outer.top = () => 0
  const drag = createNestedMotion(outer)
  drag.touch(inner)
  drag.grant()
  drag.move(-60)
  drag.move(-90)
  expect(outer.move).toHaveBeenLastCalledWith(90)
  outer.limit = () => 95
  drag.move(-135)
  expect(inner.top()).toBe(40)
  jest.advanceTimersByTime(150)
  drag.release(-1)
  jest.advanceTimersByTime(300)
  expect(inner.top()).toBe(40)
  drag.grant()
  drag.move(-200)
  expect(inner.top()).toBe(40)
})

it('does not reset motion when the page renders again with an unchanged scrollTop', () => {
  const scroll = jest.spyOn(ScrollView.prototype as any, 'scrollNative').mockImplementation(() => {})
  const page = (top: number) => <ScrollView scrollY type='nested' scrollTop={top}>
    <NestedScrollHeader><View /></NestedScrollHeader>
    <NestedScrollBody><View /></NestedScrollBody>
  </ScrollView>
  const screen = render(page(0))
  const node = screen.UNSAFE_getByType(NativeScrollView)
  fireEvent.scroll(node, { timeStamp: 50, nativeEvent: {
    contentOffset: { x: 0, y: 95 }, contentSize: { width: 320, height: 620 },
    layoutMeasurement: { width: 320, height: 480 }
  } })
  screen.rerender(page(0))
  expect(scroll).not.toHaveBeenCalled()
  screen.rerender(page(64))
  expect(scroll).toHaveBeenCalledWith(0, 64, false)
  screen.unmount()
})

it('does not treat per-frame native momentum ends as separate scroll sessions', () => {
  jest.useFakeTimers()
  const start = jest.fn(), end = jest.fn()
  const screen = render(<ScrollView scrollY type='nested' onScrollStart={start} onScrollEnd={end}>
    <NestedScrollHeader><View /></NestedScrollHeader>
    <NestedScrollBody><View /></NestedScrollBody>
  </ScrollView>)
  const native = screen.UNSAFE_getByType(NativeScrollView).props
  act(() => {
    for (const y of [0, 3, 6, 9, 10, 10]) {
      native.onScroll({ timeStamp: Date.now(), nativeEvent: {
        contentOffset: { x: 0, y }, contentSize: { width: 320, height: 620 },
        layoutMeasurement: { width: 320, height: 480 }
      } })
      native.onMomentumScrollEnd()
      jest.advanceTimersByTime(16)
    }
  })
  expect(end).not.toHaveBeenCalled()
  act(() => jest.advanceTimersByTime(120))
  expect(start).toHaveBeenCalledTimes(1)
  expect(end).toHaveBeenCalledTimes(1)
  expect(end.mock.calls[0][0].detail.scrollTop).toBe(10)
  screen.unmount()
})

it('sizes the first body child to the viewport, preserves separate offsets and lets horizontal gestures pass', async () => {
  const capture = jest.spyOn(PanResponder, 'create')
  const scroll = jest.spyOn(ScrollView.prototype as any, 'scrollNative').mockImplementation(() => {})
  const scope = new QueryScope()
  const touch = jest.fn(), upper = jest.fn(), lower = jest.fn(), change = jest.fn()
  const root = render(<QueryContext.Provider value={scope}>
    <ScrollView id='outer' type='nested' minDragDistance={12} scrollY onScrollToLower={lower}>
      <NestedScrollHeader id='header'><View testID='title' /><View testID='extra-title' /></NestedScrollHeader>
      <NestedScrollBody id='body' testID='body'>
        <View>
          <ScrollView id='inner' scrollY associativeContainer='nested-scroll-view'
            onTouchStart={touch} onScrollToUpper={upper} onScroll={change}><View /></ScrollView>
          <ScrollView id='free' scrollY><View /></ScrollView>
        </View>
        <View testID='extra-body' />
      </NestedScrollBody>
    </ScrollView>
  </QueryContext.Provider>, { createNodeMock: () => ({}) })
  const [outer, inner, free] = root.UNSAFE_getAllByType(NativeScrollView)
  const pan = capture.mock.calls[0][0]
  const layout = (height: number) => act(() => {
    outer.props.onLayout({ nativeEvent: { layout: { height, width: 320 } } })
    outer.props.onContentSizeChange(320, height + 120)
    inner.props.onLayout({ nativeEvent: { layout: { height, width: 320 } } })
    inner.props.onContentSizeChange(320, height + 800)
  })
  layout(540)
  expect(StyleSheet.flatten(root.getByTestId('body').props.style).height).toBe(540)
  layout(420)
  expect(StyleSheet.flatten(root.getByTestId('body').props.style).height).toBe(420)
  expect(root.queryByTestId('title')).toBeTruthy()
  expect(root.queryByTestId('extra-title')).toBeNull()
  expect(root.queryByTestId('extra-body')).toBeNull()
  expect(free.props.scrollEnabled).not.toBe(false)
  expect(inner.props.scrollEnabled).toBe(false)
  expect(outer.props.type).toBeUndefined()
  pan.onStartShouldSetPanResponderCapture()
  free.props.onTouchStart({})
  expect(pan.onMoveShouldSetPanResponderCapture(null, { dx: 0, dy: 80, numberActiveTouches: 1 })).toBe(false)
  pan.onStartShouldSetPanResponderCapture()
  inner.props.onTouchStart({})
  expect(touch).toHaveBeenCalledTimes(1)
  const captureMove = (dx: number, dy: number) => pan.onMoveShouldSetPanResponderCapture(null, { dx, dy, numberActiveTouches: 1 })
  expect(captureMove(40, 21)).toBe(false)
  expect(captureMove(0, 9)).toBe(false)
  expect(captureMove(0, 13)).toBe(true)
  pan.onPanResponderGrant()
  pan.onPanResponderMove(null, { dy: -210 })
  expect(scroll.mock.calls).toEqual([[0, 120, false], [0, 90, false]])
  const native = (node, y, height) => fireEvent.scroll(node, {
    timeStamp: 1100, nativeEvent: {
      contentOffset: { x: 0, y }, contentSize: { width: 320, height },
      layoutMeasurement: { width: 320, height: 420 }
    }
  })
  native(outer, 120, 540)
  native(inner, 90, 1220)
  expect(lower).toHaveBeenCalledTimes(1)
  expect(change).toHaveBeenCalledWith(expect.objectContaining({
    type: 'scroll', detail: expect.objectContaining({ deltaY: 90, scrollTop: 90, isDrag: true })
  }))
  const query = scope.query()
  query.select('#outer').scrollOffset()
  query.select('#inner').scrollOffset()
  expect((await query.exec()).map(item => item.scrollTop)).toEqual([120, 90])
  pan.onPanResponderMove(null, { dy: -90 })
  expect(scroll.mock.calls.slice(-2)).toEqual([[0, 0, false], [0, 90, false]])
  native(inner, 0, 1220)
  expect(upper).toHaveBeenCalledTimes(1)
  pan.onPanResponderTerminate()
  root.unmount()
  expect(scope.find('#outer')).toHaveLength(0)
  expect(scope.find('#inner')).toHaveLength(0)
})
