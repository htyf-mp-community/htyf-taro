import * as React from 'react'
import { act, fireEvent, render } from '@testing-library/react-native'
import { PanResponder, Platform, ScrollView as NativeScrollView, View } from 'react-native'

import DraggableSheet, { snapTarget } from '../components/DraggableSheet'
import ScrollView from '../components/ScrollView'
import { QueryContext, QueryScope } from '../query'

function mount (props = {}, child = <View />) {
  const scope = new QueryScope()
  const change = jest.fn()
  const sheet = (extra = {}) => (
    <QueryContext.Provider value={scope}>
      <DraggableSheet id='sheet' testID='box' onSizeUpdate={change} {...props} {...extra}>{child}</DraggableSheet>
    </QueryContext.Provider>
  )
  const root = render(sheet(), { createNodeMock: () => ({}) })
  // The RN test renderer supplies a View instance with a no-op native measure method.
  scope.find('#sheet')[0].node.measureInWindow = fn => fn(0, 20, 400, 800)
  const layout = (height = 800) => fireEvent(root.getByTestId('box'), 'layout', { nativeEvent: { layout: { height, width: 400 } } })
  const getHandle = async () => (await scope.query().select('#sheet').node().exec())[0].node
  return { scope, root, change, layout, getHandle, rerender: extra => root.rerender(sheet(extra)) }
}

afterEach(() => {
  jest.restoreAllMocks()
  jest.useRealTimers()
})

it('keeps node controls separate from measurements and honors size over pixels', async () => {
  const { scope, layout, change, getHandle, rerender } = mount()
  const node = await getHandle()
  act(() => node.scrollTo({ pixels: 600, animated: false }))
  expect(change).not.toHaveBeenCalled()
  layout()
  expect(change).toHaveBeenLastCalledWith({ size: 0.75, pixels: 600 })
  expect((await scope.query().select('#sheet').boundingClientRect().exec())[0]).toMatchObject({ top: 20, height: 800 })
  act(() => node.scrollTo({ size: 0, pixels: 800, animated: false }))
  expect(change).toHaveBeenLastCalledWith({ size: 0.25, pixels: 200 })
  act(() => node.scrollTo({ pixels: 3000, animated: false }))
  expect(change).toHaveBeenLastCalledWith({ size: 1, pixels: 800 })
  rerender({ maxChildSize: 0.75 })
  layout(400)
  expect(change).toHaveBeenLastCalledWith({ size: 0.75, pixels: 300 })
  expect(await getHandle()).toBe(node)
})

it('interrupts animations and removes the node and its callbacks on unmount', async () => {
  jest.useFakeTimers()
  const { scope, layout, change, getHandle, root } = mount()
  layout()
  expect(change).toHaveBeenLastCalledWith({ size: 0.5, pixels: 400 })
  const node = await getHandle()
  act(() => node.scrollTo({ size: 1, duration: 200, easingFunction: 'linear' }))
  act(() => jest.advanceTimersByTime(100))
  const mid = change.mock.calls.at(-1)[0].size
  expect(mid).toBeGreaterThan(0.5)
  expect(mid).toBeLessThan(1)
  act(() => node.scrollTo({ size: 0.375, animated: false }))
  act(() => jest.advanceTimersByTime(300))
  expect(change).toHaveBeenLastCalledWith({ size: 0.375, pixels: 300 })
  act(() => node.scrollTo({ size: 1 }))
  root.unmount()
  change.mockClear()
  node.scrollTo({ size: 0.25, animated: false })
  act(() => jest.advanceTimersByTime(400))
  expect(change).not.toHaveBeenCalled()
  expect(await scope.query().select('#sheet').node().exec()).toEqual([null])
})

it('snaps to the nearest valid point or moves in the swipe direction', () => {
  const snap = velocity => snapTarget(0.6, velocity, 0.25, 0.9, [0.75, Infinity, 0.2, 1, 0.5])
  expect(snap(0)).toBe(0.5)
  expect(snap(-1)).toBe(0.75)
  expect(snap(1)).toBe(0.5)
  expect(snapTarget(0.9, -1, 0.25, 0.9, [])).toBe(0.9)
})

it('hands the first Android swipe to the list and returns downward motion to the panel at zero', () => {
  const platform = Platform.OS
  try {
    Platform.OS = 'android'
    const create = jest.spyOn(PanResponder, 'create')
    const { root, layout, change } = mount({ initialChildSize: 1 },
      <ScrollView scrollY associativeContainer='draggable-sheet'><View /></ScrollView>)
    layout()
    const native = () => root.UNSAFE_getByType(NativeScrollView)
    const moveList = jest.spyOn(root.UNSAFE_getByType(ScrollView).instance, 'scrollToOffset').mockImplementation(() => {})
    const pan = create.mock.calls[0][0]
    const begin = dy => {
      pan.onStartShouldSetPanResponderCapture()
      native().props.onTouchStart({})
      return pan.onMoveShouldSetPanResponderCapture(null, { dx: 0, dy })
    }
    const scroll = y => act(() => native().props.onScroll({
      timeStamp: 123, nativeEvent: {
        contentOffset: { x: 0, y }, contentSize: { height: 1400, width: 400 }, layoutMeasurement: { height: 800, width: 400 }
      }
    }))
    expect(native().props.scrollEnabled).toBe(false)
    expect(begin(-10)).toBe(true)
    act(() => {
      pan.onPanResponderGrant()
      pan.onPanResponderMove(null, { dy: -100 })
    })
    expect(moveList).toHaveBeenCalledWith(0, 100, false)
    scroll(100)
    expect(native().props.scrollEnabled).toBe(false)
    act(() => pan.onPanResponderRelease(null, { vy: 0 }))
    expect(native().props.scrollEnabled).toBe(true)
    expect(begin(10)).toBe(false)
    scroll(0)
    expect(native().props.scrollEnabled).toBe(false)
    expect(begin(10)).toBe(true)
    act(() => {
      pan.onPanResponderGrant()
      pan.onPanResponderMove(null, { dy: 240 })
      pan.onPanResponderRelease(null, { vy: 0 })
    })
    expect(change).toHaveBeenLastCalledWith({ size: 0.7, pixels: 560 })
  } finally {
    Platform.OS = platform
  }
})

it('expands before scrolling, yields to the list, then collapses at the top', () => {
  jest.useFakeTimers()
  const create = jest.spyOn(PanResponder, 'create')
  const touch = jest.fn()
  const { root, layout, change } = mount({ snap: true, snapSizes: [0.5] },
    <ScrollView scrollY associativeContainer='draggable-sheet' onTouchStart={touch}><View /></ScrollView>)
  layout()
  const native = () => root.UNSAFE_getByType(NativeScrollView)
  const pan = create.mock.calls[0][0]
  const captures = (dy, dx = 0) => pan.onMoveShouldSetPanResponderCapture(null, { dx, dy })
  const drag = dy => act(() => {
    pan.onPanResponderGrant()
    pan.onPanResponderMove(null, { dy })
    pan.onPanResponderRelease(null, { vy: 0 })
    jest.advanceTimersByTime(250)
  })
  expect(native().props.scrollEnabled).toBe(false)
  expect(captures(-10, 25)).toBe(false)
  expect(captures(-10)).toBe(true)
  drag(-320)
  expect(change).toHaveBeenLastCalledWith({ size: 1, pixels: 800 })
  expect(native().props.scrollEnabled).toBe(true)
  const scroll = y => act(() => native().props.onScroll({
    timeStamp: 123, nativeEvent: {
      contentOffset: { x: 0, y }, contentSize: { height: 1400, width: 400 }, layoutMeasurement: { height: 800, width: 400 }
    }
  }))
  scroll(120)
  pan.onStartShouldSetPanResponderCapture()
  native().props.onTouchStart({})
  expect(touch).toHaveBeenCalledTimes(1)
  expect(captures(40)).toBe(false)
  expect(captures(-40)).toBe(false)
  scroll(0)
  expect(captures(40)).toBe(true)
  drag(440)
  expect(change).toHaveBeenLastCalledWith({ size: 0.5, pixels: 400 })
  expect(native().props.scrollEnabled).toBe(false)
})
