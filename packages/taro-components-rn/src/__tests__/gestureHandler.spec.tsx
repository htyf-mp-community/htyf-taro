import * as React from 'react'
import { act, fireEvent, render } from '@testing-library/react-native'
import { QueryContext, QueryScope } from '../query'
import {
  DoubleTapGestureHandler, ForcePressGestureHandler, HorizontalDragGestureHandler,
  LongPressGestureHandler, PanGestureHandler, ScaleGestureHandler, TapGestureHandler, VerticalDragGestureHandler
} from '../components/GestureHandler'

function point (pageX: number, pageY: number, timestamp: number, identifier = 1, force?: number) {
  return { pageX, pageY, timestamp, identifier: String(identifier), force }
}
function setup (children, scope = new QueryScope()) {
  const root = render(<QueryContext.Provider value={scope}>{children}</QueryContext.Provider>)
  const send = (name: string, ...changedTouches: ReturnType<typeof point>[]) =>
    fireEvent(root.getByTestId('inner'), 'touch' + name, { nativeEvent: { changedTouches } })
  return { send, root, scope }
}
const states = fn => fn.mock.calls.map(([event]) => event.state)
afterEach(() => jest.useRealTimers())

it('looks up current page methods with the page receiver and detaches on dispose', () => {
  const page = { seen: 0, hit (e) { this.seen += e.absoluteX } }
  const { send, scope } = setup(<TapGestureHandler testID='inner' onGestureWorklet='hit'/>)
  scope.bindPageMethods(() => [page])
  send('Start', point(6, 4, 0))
  send('End', point(6, 4, 45))
  expect(page.seen).toBe(6)
  scope.dispose()
  send('Start', point(6, 4, 300))
  send('End', point(6, 4, 340))
  expect(page.seen).toBe(6)
})

it('delays the nested single tap until a double tap is excluded and cancels timers on unmount', () => {
  jest.useFakeTimers()
  const single = jest.fn(), double = jest.fn()
  const { send, root } = setup(<TapGestureHandler onGestureWorklet={single}>
    <DoubleTapGestureHandler testID='inner' onGestureWorklet={double}/>
  </TapGestureHandler>)
  const tap = time => {
    send('Start', point(20, 40, time))
    send('End', point(20, 40, time + 40))
  }
  tap(0)
  tap(140)
  expect(states(double)).toEqual([1])
  expect(single).not.toHaveBeenCalled()
  tap(600)
  act(() => jest.advanceTimersByTime(350))
  expect(states(single)).toEqual([1])
  tap(1000)
  root.unmount()
  act(() => jest.advanceTimersByTime(400))
  expect(single).toHaveBeenCalledTimes(1)
})

it('reports incremental movement, release velocity, and competing directions', () => {
  const x = jest.fn(), y = jest.fn()
  const { send } = setup(<VerticalDragGestureHandler onGestureWorklet={y}>
    <HorizontalDragGestureHandler testID='inner' onGestureWorklet={x}/>
  </VerticalDragGestureHandler>)
  send('Start', point(0, 0, 20))
  send('Move', point(10, 0, 40))
  send('Move', point(18, 1, 60))
  send('End', point(18, 1, 70))
  expect(states(x)).toEqual([0, 1, 2, 3])
  expect(states(y)).toEqual([0, 4])
  expect(x.mock.calls[2][0]).toMatchObject({ deltaX: 8, deltaY: 1, absoluteX: 18 })
  expect(x.mock.calls[3][0].velocityX).toBe(400)
  send('Start', point(1, 0, 100))
  send('Move', point(2, 18, 120))
  send('Cancel', point(2, 18, 140))
  expect(states(y).slice(-3)).toEqual([0, 1, 4])
})

it('respects per-move and activation vetoes and normalizes touch identifiers', () => {
  const pan = jest.fn(), move = jest.fn(e => e.clientX > 20)
  const { send } = setup(<PanGestureHandler testID='inner' onGestureWorklet={pan}
    shouldResponseOnMoveWorklet={move} shouldAcceptGestureWorklet={() => false}/>)
  send('Start', point(0, 0, 0))
  send('Move', point(15, 2, 10))
  expect(states(pan)).toEqual([0])
  send('Move', point(24, 4, 20))
  expect(move).toHaveBeenLastCalledWith(expect.objectContaining({ identifier: 1, deltaX: 9, deltaY: 2 }))
  expect(states(pan)).toEqual([0, 4])
})

it('allows tagged nested recognizers to run simultaneously', () => {
  const pan = jest.fn(), y = jest.fn()
  const { send } = setup(<VerticalDragGestureHandler tag='vertical' onGestureWorklet={y}>
    <PanGestureHandler testID='inner' simultaneousHandlers={['vertical']} onGestureWorklet={pan}/>
  </VerticalDragGestureHandler>)
  send('Start', point(5, 0, 10))
  send('Move', point(5, 15, 20))
  send('Move', point(5, 22, 30))
  send('End', point(5, 22, 40))
  expect(states(pan)).toEqual([0, 1, 2, 3])
  expect(states(y)).toEqual(states(pan))
})

it('long press has a threshold, translation and no callback after unmount', () => {
  jest.useFakeTimers()
  const fn = jest.fn()
  const { send, root } = setup(<LongPressGestureHandler testID='inner' onGestureWorklet={fn}/>)
  send('Start', point(5, 8, 0))
  act(() => jest.advanceTimersByTime(510))
  send('Move', point(9, 23, 570))
  send('End', point(9, 23, 610))
  expect(states(fn)).toEqual([0, 1, 2, 3])
  expect(fn.mock.calls[2][0]).toMatchObject({ translationX: 4, translationY: 15 })
  send('Start', point(0, 1, 1000))
  root.unmount()
  act(() => jest.advanceTimersByTime(600))
  expect(states(fn).slice(-1)).toEqual([0])
})

it('does not infer pressure from duration, only responds to force data', () => {
  const fn = jest.fn()
  const { send } = setup(<ForcePressGestureHandler testID='inner' onGestureWorklet={fn}/>)
  send('Start', point(0, 0, 20))
  send('End', point(0, 0, 1050))
  expect(states(fn)).toEqual([0, 4])
  send('Start', point(0, 0, 1200))
  send('Move', point(0, 0, 1290, 1, 0.7))
  send('Move', point(0, 0, 1320, 1, 0.8))
  send('End', point(0, 0, 1370))
  expect(states(fn).slice(-4)).toEqual([0, 1, 2, 3])
  expect(fn.mock.calls[4][0].pressure).toBe(0.8)
})

it('tracks pinch, rotation and the two-to-one-finger handoff without a focal jump', () => {
  const fn = jest.fn()
  const { send } = setup(<ScaleGestureHandler testID='inner' onGestureWorklet={fn}/>)
  send('Start', point(0, 0, 0), point(10, 0, 0, 2))
  send('Move', point(0, 20, 20, 2))
  expect(fn.mock.calls[1][0]).toMatchObject({
    state: 2, focalX: 0, focalY: 10, scale: 2, rotation: Math.PI / 2, pointerCount: 2
  })
  send('End', point(0, 20, 30, 2))
  send('Move', point(4, 9, 60))
  send('End', point(4, 9, 70))
  expect(states(fn)).toEqual([1, 2, 3, 1, 2, 3])
  expect(fn.mock.calls[3][0]).toMatchObject({ focalDeltaX: 0, focalDeltaY: 0, pointerCount: 1, scale: 1 })
  expect(fn.mock.calls[5][0].pointerCount).toBe(0)
})
