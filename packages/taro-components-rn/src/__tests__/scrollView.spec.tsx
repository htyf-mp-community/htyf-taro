import { act, render } from '@testing-library/react-native'
import * as React from 'react'
import { ScrollView as NativeScrollView } from 'react-native'

import ScrollView from '../components/ScrollView'
import { QueryContext, QueryScope } from '../query'

afterEach(() => { jest.useRealTimers() })

it('preserves a drag across parent renders until an offset prop changes', () => {
  const page = (top: number) => <ScrollView scrollY scrollTop={top} />
  const screen = render(page(0))
  const instance = screen.UNSAFE_getByType(ScrollView).instance
  const scroll = jest.spyOn(instance, 'scrollToOffset')
  act(() => screen.UNSAFE_getByType(NativeScrollView).props.onScroll(move('y', 185, 50)))
  screen.rerender(page(0))
  expect(scroll).not.toHaveBeenCalled()
  screen.rerender(page(64))
  expect(scroll).toHaveBeenCalledWith(0, 64)
})

function move (axis: 'x' | 'y', value: number, timeStamp: number) {
  return { timeStamp, nativeEvent: {
    contentOffset: { x: 0, y: 0, [axis]: value },
    contentSize: { width: 800, height: 800 },
    layoutMeasurement: { width: 320, height: 320 }
  } }
}

describe('ScrollView', () => {
  it('ScrollView render', () => {
    const wrapper = render(<ScrollView>scroll me</ScrollView>).toJSON()
    expect(wrapper).toMatchSnapshot()
  })

  it('dispatches drag, scroll and momentum phases without ending a held drag', () => {
    jest.useFakeTimers()
    const trace: any[] = []
    const log = (event: any) => trace.push(event)
    const page = render(<ScrollView id='feed' data-section='list' scrollY enhanced fastDeceleration
      showScrollbar={false} onDragStart={log} onDragging={log} onDragEnd={log}
      onScrollStart={log} onScroll={log} onScrollEnd={log} />)
    const native = page.UNSAFE_getByType(NativeScrollView).props
    expect(native.showsVerticalScrollIndicator).toBe(false)
    expect(native.decelerationRate).toBe('fast')
    expect(native.onDragging).toBeUndefined()
    act(() => {
      native.onScrollBeginDrag()
      native.onScroll(move('y', 10, 10))
      jest.advanceTimersByTime(500)
      native.onScroll(move('y', 30, 30))
      native.onScrollEndDrag({ nativeEvent: { velocity: { x: 0, y: 1.25 } } })
      native.onScroll(move('y', 45, 50))
      native.onMomentumScrollEnd()
      jest.advanceTimersByTime(300)
    })
    expect(trace.map(e => e.type)).toEqual([
      'dragstart', 'dragging', 'scrollstart', 'scroll', 'dragging', 'scroll', 'dragend', 'scroll', 'scrollend'
    ])
    expect(trace[3].target).toMatchObject({ id: 'feed', dataset: { section: 'list' } })
    expect(trace[3].detail.isDrag).toBe(true)
    expect(trace[4].detail).toEqual({ scrollTop: 30, scrollLeft: 0, velocity: 1 })
    expect(trace[6].detail.velocity).toBe(1.25)
    expect(trace[7].detail).toMatchObject({ deltaY: 15, isDrag: false })
    expect(trace[8].detail).toMatchObject({ scrollTop: 45, isDrag: false })
  })

  it.each(['x', 'y'] as const)('fires exactly at the %s boundary with zero thresholds and rearms after leaving', axis => {
    const upper = jest.fn(), lower = jest.fn()
    const screen = render(<ScrollView scrollX={axis === 'x'} scrollY={axis === 'y'}
      upperThreshold={0} lowerThreshold={0} onScrollToLower={lower} onScrollToUpper={upper} />)
    const native = screen.UNSAFE_getByType(NativeScrollView).props
    act(() => {
      for (const pos of [0, 1, 479, 480, 480, 1, 0, 0, 480]) native.onScroll(move(axis, pos, Date.now()))
    })
    expect(lower).toHaveBeenCalledTimes(2)
    expect(upper).toHaveBeenCalledTimes(1)
    expect(upper.mock.calls[0][0]).toMatchObject({
      type: 'scrolltoupper', detail: { direction: axis === 'x' ? 'left' : 'top' }, distanceFromTop: 0
    })
    expect(lower.mock.calls[0][0]).toMatchObject({
      type: 'scrolltolower', detail: { direction: axis === 'x' ? 'right' : 'bottom' }, distanceFromEnd: 0
    })
  })

  it('resolves named handlers at dispatch time and clears pending end events on unmount', () => {
    jest.useFakeTimers()
    const scope = new QueryScope()
    const types: string[] = []
    scope.bindPageMethods(() => [{ listen: e => types.push(e.type) }])
    const screen = render(<QueryContext.Provider value={scope}>
      <ScrollView scrollY onScrollStartWorklet='listen' onScrollUpdateWorklet='listen'
        onScrollEndWorklet='listen' onDragStart={() => { throw new Error('enhanced required') }} />
    </QueryContext.Provider>)
    const native = screen.UNSAFE_getByType(NativeScrollView).props
    act(() => {
      native.onScroll(move('y', 24, 30))
      native.onScroll(move('y', 43, 51))
      jest.advanceTimersByTime(130)
      native.onScrollBeginDrag()
      native.onScroll(move('y', 30, 250))
      native.onScrollEndDrag({ nativeEvent: {} })
    })
    screen.unmount()
    act(() => jest.advanceTimersByTime(300))
    expect(types).toEqual(['scrollstart', 'scroll', 'scroll', 'scrollend', 'scrollstart', 'scroll'])
  })
})
