import * as React from 'react'
import { act, fireEvent, render } from '@testing-library/react-native'
import { Animated, Image, Modal, PanResponder, View } from 'react-native'
import { QueryContext, QueryScope } from '../query'
import PageContainer from '../components/PageContainer'
import ShareElement, { PanelElements } from '../components/ShareElement'
import { Elements } from '../components/ShareElement/registry'
import { flightPath, rect } from '../components/ShareElement/motion'
import { prepareFlights } from '../components/ShareElement/flight'
import * as flights from '../components/ShareElement/flight'
import * as surface from '../components/Canvas/surface'

afterEach(() => {
  jest.restoreAllMocks()
  jest.useRealTimers()
})

const small = rect(10, 80, 60, 100), large = rect(70, 5, 220, 170)

it('honors endpoints, timing curves and geometry for both directions', () => {
  for (const type of ['linear', 'materialRectArc', 'materialRectCenterArc', 'elasticInOut', 'elasticOut',
    'bounceInOut', 'bounceOut', 'cubic-bezier(0.4, 0, 0.2, 1)']) {
    const path = flightPath(small, large, { rectTweenType: type, easingFunction: 'linear' })
    expect(path(0)).toEqual(small)
    expect(path(1)).toEqual(large)
    const mid = path(0.5)
    expect(Object.values(mid).every(Number.isFinite)).toBe(true)
    expect(mid.left + mid.width).toBeCloseTo(mid.right)
    expect(mid.top + mid.height).toBeCloseTo(mid.bottom)
    if (type === 'linear') expect(mid).toEqual(rect(40, 42.5, 140, 135))
    if (type.startsWith('material')) expect(mid.left).not.toBeCloseTo(40)
  }
  expect(flightPath(large, small, { rectTweenType: 'linear', easingFunction: 'ease-out' })(0.5).width).toBeLessThan(140)
})

function host (x, y, width, height) {
  return { measureInWindow: fn => fn(x, y, width, height) } as View
}

function scene (settings = {}) {
  const a = new QueryScope(), b = new QueryScope()
  const panel = new Elements()
  const list = jest.fn(() => rect(1, 2, 22, 33))
  const detail = jest.fn()
  a.bindPageMethods(() => [{ list, detail }])
  const make = (duplicate = false) => <QueryContext.Provider value={a}>
    <ShareElement mapkey='foo' transform id='a' onFrameWorklet='list' {...settings}>A</ShareElement>
    <ShareElement mapkey='foo' transform={duplicate} id='other'>Other</ShareElement>
    <QueryContext.Provider value={b}>
      <ShareElement mapkey='foo' transform id='b'>B</ShareElement>
    </QueryContext.Provider>
    <PanelElements.Provider value={panel}>
      <ShareElement mapkey='foo' transform id='detail' onFrameWorklet='detail'>Detail</ShareElement>
    </PanelElements.Provider>
  </QueryContext.Provider>
  const screen = render(make())
  a.layers.get('foo')!.node.current!.measureInWindow = host(20, 110, 60, 100).measureInWindow
  panel.get('foo')!.node.current!.measureInWindow = host(80, 35, 220, 170).measureInWindow
  const image = { encodeToBase64: jest.fn(() => 'encoded'), dispose: jest.fn() }
  const capture = jest.fn(async () => image)
  jest.spyOn(surface, 'graphics').mockReturnValue({ ImageFormat: { PNG: 4 }, makeImageFromView: capture } as any)
  const prepare = (push = true, swipe = false) => prepareFlights(host(10, 30, 400, 900), a.layers, panel, push, swipe)
  return { a, b, panel, make, list, detail, screen, image, capture, prepare }
}

it('pairs transformed nodes in the current page only, ignoring missing and ambiguous keys', async () => {
  const { a, b, panel, make, screen, prepare } = scene()
  expect(a.layers.pairs(panel)).toHaveLength(1)
  expect(a.layers.get('foo')).not.toBe(b.layers.get('foo'))
  screen.rerender(make(true))
  expect(await prepare()).toEqual([])
  screen.rerender(make())
  expect(a.layers.pairs(panel)).toHaveLength(1)
  screen.unmount()
  expect(panel.get('foo')).toBeUndefined()
  expect(a.layers.get('foo')).toBeUndefined()
})

it('selects the destination for each direction and applies custom frame rectangles in modal coordinates', async () => {
  const { a, panel, prepare, list, detail, image, capture } = scene()
  const [push] = await prepare()
  expect(capture).toHaveBeenCalledWith(panel.get('foo')!.node)
  expect(push.image).toBe('data:image/png;base64,encoded')
  expect(push.duration).toBe(300)
  push.draw(0.5)
  expect(detail).toHaveBeenCalledWith(expect.objectContaining({ direction: 0, begin: small, end: large, progress: 0.5 }))
  expect(list).not.toHaveBeenCalled()
  const [pop] = await prepare(false)
  expect(capture).toHaveBeenLastCalledWith(a.layers.get('foo')!.node)
  pop.update = jest.fn()
  pop.draw(0.45)
  expect(list).toHaveBeenCalledWith(expect.objectContaining({ direction: 1, begin: large, end: small, progress: 0.45 }))
  expect(pop.update).toHaveBeenCalledWith(rect(1, 2, 22, 33))
  expect(image.dispose).toHaveBeenCalledTimes(2)
  expect(await prepare(false, true)).toEqual([])
})

it('can use a source shuttle on push and opt in to gesture return, with graceful capture failure', async () => {
  const { list, capture, prepare, image } = scene({ shuttleOnPush: 'from', transitionOnGesture: true })
  const [push] = await prepare()
  push.draw(0.5)
  expect(list).toHaveBeenCalledTimes(1)
  expect(await prepare(false, true)).toHaveLength(1)
  capture.mockRejectedValueOnce(new Error('surface unavailable'))
  expect(await prepare()).toEqual([])
  image.encodeToBase64.mockImplementationOnce(() => { throw new Error('codec') })
  expect(await prepare()).toEqual([])
  expect(image.dispose).toHaveBeenCalledTimes(3)
})

it('discards a bitmap if its view is unmounted during capture', async () => {
  const { screen, prepare, image, capture } = scene()
  capture.mockImplementationOnce(async () => { screen.unmount(); return image })
  expect(await prepare()).toEqual([])
  expect(image.dispose).toHaveBeenCalledTimes(1)
})

function mount (props = {}, pair = false) {
  const scope = new QueryScope()
  const events: string[] = []
  const log = event => {
    expect(event.currentTarget.id).toBe('panel')
    events.push(event.type)
  }
  const tree = (show: boolean) => <QueryContext.Provider value={scope}>
    {pair && <ShareElement mapkey='slow' transform />}
    <PageContainer id='panel' duration={0} show={show} onClickOverlay={log} onRequestClose={log}
      onBeforeEnter={log} onEnter={log} onAfterEnter={log} onBeforeLeave={log} onLeave={log} onAfterLeave={log}
      onEnterCancelled={log} onLeaveCancelled={log} {...props}>
      <View testID='body' />
      {pair && <ShareElement mapkey='slow' transform />}
    </PageContainer>
  </QueryContext.Provider>
  const root = render(tree(false))
  const show = (value = true) => root.rerender(tree(value))
  const layout = () => fireEvent(root.UNSAFE_getAllByType(View).find(e => e.props.onLayout)!, 'layout', {})
  return { scope, events, root, show, layout }
}

it('allows cold snapshot startup and decoding to finish on separate clocks', async () => {
  jest.useFakeTimers()
  const flight = { key: 'slow', duration: 88, image: 'data:image/png;base64,dGVzdA==',
    begin: small, hide: jest.fn(), draw: jest.fn() }
  jest.spyOn(flights, 'prepareFlights').mockImplementationOnce(() =>
    new Promise(resolve => setTimeout(() => resolve([flight]), 650)))
  const { show, layout, root, events } = mount({}, true)
  show()
  layout()
  await act(async () => { jest.advanceTimersByTime(650) })
  act(() => { jest.advanceTimersByTime(240) })
  expect(events).toEqual(['beforeenter'])
  fireEvent(root.UNSAFE_getByType(Image), 'load')
  expect(flight.hide).toHaveBeenCalledWith(true)
  act(() => { jest.advanceTimersByTime(120) })
  expect(flight.draw).toHaveBeenLastCalledWith(1)
  expect(flight.hide).toHaveBeenLastCalledWith(false)
  expect(events).toEqual(['beforeenter', 'enter', 'afterenter'])
})

it('falls back to an ordinary transition when native capture never responds', () => {
  jest.useFakeTimers()
  jest.spyOn(flights, 'prepareFlights').mockReturnValueOnce(new Promise(() => {}))
  const { show, layout, events } = mount({}, true)
  show()
  layout()
  act(() => { jest.advanceTimersByTime(1100) })
  expect(events).toEqual(['beforeenter', 'enter', 'afterenter'])
})

it('keeps the modal mounted through leave and consumes a return only while it owns the page', () => {
  const { scope, events, root, show, layout } = mount()
  expect(scope.layers.back()).toBe(false)
  show()
  expect(events).toEqual(['beforeenter'])
  expect(scope.layers.claim(() => {})).toBeUndefined()
  layout()
  fireEvent.press(root.getByTestId('page-container-overlay'))
  expect(root.getByTestId('body')).toBeTruthy()
  act(() => { expect(scope.layers.back()).toBe(true) })
  expect(events).toEqual(['beforeenter', 'enter', 'afterenter', 'clickoverlay',
    'requestclose', 'beforeleave', 'leave', 'afterleave'])
  expect(root.queryByTestId('body')).toBeNull()
  expect(scope.layers.back()).toBe(false)
  show(false)
  show()
  layout()
  fireEvent(root.UNSAFE_getByType(Modal), 'requestClose')
  expect(events.slice(-4)).toEqual(['requestclose', 'beforeleave', 'leave', 'afterleave'])
})

it('cancels interrupted transitions without emitting stale completion events', () => {
  const queue: Function[] = []
  const stop = jest.fn()
  jest.spyOn(Animated, 'timing').mockImplementation(() => ({
    start: cb => queue.push(cb!), stop, reset: jest.fn()
  }))
  const { events, show, layout, root, scope } = mount({ duration: 500 })
  show()
  layout()
  show(false)
  expect(root.getByTestId('body')).toBeTruthy()
  show()
  act(() => queue.forEach(fn => fn({ finished: true })))
  expect(events).toEqual(['beforeenter', 'enter', 'entercancelled', 'beforeleave', 'leave',
    'leavecancelled', 'beforeenter', 'enter', 'afterenter'])
  expect(stop.mock.calls.length).toBeGreaterThanOrEqual(2)
  root.unmount()
  expect(scope.layers.back()).toBe(false)
})

it('distinguishes downward swipes from short moves and horizontal swipes away from the edge', () => {
  const pan = jest.spyOn(PanResponder, 'create')
  const { show, layout, events } = mount({ closeOnSlideDown: true })
  show()
  layout()
  const handlers = pan.mock.calls.map(([h]) => h).find(h => h.onMoveShouldSetPanResponderCapture)!
  const move = props => handlers.onMoveShouldSetPanResponderCapture!({} as any, { numberActiveTouches: 1, x0: 45, dx: 2, dy: 91, ...props } as any)
  expect(move({ dx: 140 })).toBe(false)
  expect(move({ dy: 6 })).toBe(false)
  expect(move({ numberActiveTouches: 2 })).toBe(false)
  expect(move({})).toBe(true)
  const touch = (pageY: number) => ({ nativeEvent: { pageX: 40, pageY, touches: [{}] } }) as any
  handlers.onStartShouldSetPanResponderCapture!(touch(140), {} as any)
  expect(handlers.onStartShouldSetPanResponder!(touch(140), {} as any)).toBe(true)
  act(() => handlers.onPanResponderRelease!(touch(231), { dx: 0, dy: 91, vy: 0 } as any))
  expect(events.slice(-3)).toEqual(['beforeleave', 'leave', 'afterleave'])
})
