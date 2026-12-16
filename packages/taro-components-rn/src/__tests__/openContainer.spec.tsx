import * as React from 'react'
import { act, fireEvent, render } from '@testing-library/react-native'
import { Image, PanResponder, View } from 'react-native'
import OpenScreen, { OpenReturn } from '../../../taro-router-rn/src/view/OpenScreen'
import { containerOptions, containerPush, openSource } from '../../../taro-router-rn/src/openContainer'
import OpenContainer from '../components/OpenContainer'
import TaroView from '../components/View'
import { QueryContext, QueryScope } from '../query'

jest.mock('@htyf-mp/taro-router-rn', () => jest.requireActual('../../../taro-router-rn/src/openContainer'))

afterEach(() => {
  jest.restoreAllMocks()
  jest.useRealTimers()
})

it('binds a child click to the nearest card and does not include a drag or later callback', () => {
  const pan = jest.spyOn(PanResponder, 'create')
  const scope = new QueryScope()
  scope.routeKey = 'list'
  const click = jest.fn(() => openSource(containerPush({ type: 'PUSH' }, 'list')))
  render(<QueryContext.Provider value={scope}>
    <OpenContainer closedColor='#fff'>
      <OpenContainer closedColor='#123456' closeBorderRadius={22}>
        <TaroView id='trigger' onClick={click} />
      </OpenContainer>
    </OpenContainer>
  </QueryContext.Provider>)
  const responder = pan.mock.calls.map(([h]) => h).find(h => h.onStartShouldSetPanResponder?.({} as any, {} as any))!
  const touch = (timestamp: number) => ({ nativeEvent: { timestamp } } as any)
  for (const dx of [42, 1]) act(() => {
    responder.onPanResponderGrant!(touch(100), {} as any)
    responder.onPanResponderRelease!(touch(160), { dx, dy: 0 } as any)
  })
  expect(click).toHaveBeenCalledTimes(1)
  expect(click.mock.results[0].value).toMatchObject({
    routeKey: 'list', options: { closedColor: '#123456', closedRadius: 22 }
  })
  expect(openSource(containerPush({ type: 'PUSH' }, 'list'))).toBeUndefined()
})

async function mount (overrides = {}) {
  jest.useFakeTimers()
  const source = {
    options: containerOptions({ transitionType: 'fadeThrough', closedColor: '#334455',
      middleColor: '#ffbc00', openColor: '#fafafa', closedBorderRadius: 22 }),
    measure: jest.fn(async () => ({ left: 30, top: 220, width: 160, height: 70 })),
    picture: jest.fn(async () => 'data:image/png;base64,picture'),
    ...overrides
  }
  let blur, close
  const unsubscribe = jest.fn()
  const navigation = {
    isFocused: jest.fn(() => true), goBack: jest.fn(),
    addListener: jest.fn((_, handler) => { blur = handler; return unsubscribe })
  }
  const onMount = jest.fn(), leave = jest.fn()
  function Page () {
    close = React.useContext(OpenReturn)
    React.useEffect(() => { onMount() }, [])
    return <View testID='detail' />
  }
  const root = render(<OpenScreen source={source} navigation={navigation}><Page /></OpenScreen>)
  const host = root.UNSAFE_getAllByType(View).find(v => !!v.props.onLayout)!
  host.instance.measureInWindow = fn => fn(10, 20, 400, 800)
  await act(async () => { host.props.onLayout(); host.props.onLayout() })
  const frame = () => root.getByTestId('open-container-window')
  const wait = ms => act(() => { jest.advanceTimersByTime(ms) })
  return { root, frame, wait, onMount, leave, blur, back: () => act(() => close(leave)), unsubscribe, navigation, source }
}

it('opens the real page once, waits for decoding and reverses the transition before replaying exactly one return', async () => {
  const { root, source, frame, wait, back, onMount, leave, unsubscribe } = await mount()
  expect(source.measure).toHaveBeenCalledTimes(1)
  expect(frame()).toHaveStyle({ left: 20, top: 200, borderRadius: 22, opacity: 0 })
  const photo = root.UNSAFE_getByType(Image)
  expect(photo.props.resizeMode).toBe('contain')
  fireEvent(photo, 'load')
  wait(156)
  expect(frame().props.pointerEvents).toBe('none')
  expect(frame().props.style[1].width).toBeGreaterThan(160)
  wait(175)
  expect(frame().props.pointerEvents).toBe('auto')
  expect(frame()).toHaveStyle({ backgroundColor: '#fafafa' })
  back()
  wait(100)
  back()
  expect(leave).not.toHaveBeenCalled()
  wait(230)
  expect(leave).toHaveBeenCalledTimes(1)
  expect(onMount).toHaveBeenCalledTimes(1)
  root.unmount()
  expect(unsubscribe).toHaveBeenCalled()
})

it('opens without a bitmap and cancels stale returns on blur or unmount', async () => {
  const { frame, back, wait, leave, blur, root } = await mount({ picture: async () => { throw Error('capture') } })
  wait(360)
  expect(frame().props.pointerEvents).toBe('auto')
  back()
  wait(96)
  act(() => blur())
  wait(500)
  expect(leave).not.toHaveBeenCalled()
  expect(frame().props.pointerEvents).toBe('auto')
  back()
  root.unmount()
  wait(350)
  expect(leave).not.toHaveBeenCalled()
})

it('reveals a page after the measurement timeout and ignores late results', async () => {
  let finish
  const { frame, wait, back, leave } = await mount({ measure: () => new Promise(resolve => { finish = resolve }) })
  wait(1010)
  expect(frame().props.pointerEvents).toBe('auto')
  await act(async () => finish({ left: 30, top: 220, width: 160, height: 70 }))
  expect(frame().props.pointerEvents).toBe('auto')
  back()
  expect(leave).toHaveBeenCalledTimes(1)
})

it('recovers from a stuck image and only captures a single rightward edge swipe', async () => {
  const pan = jest.spyOn(PanResponder, 'create')
  const { frame, wait, navigation } = await mount()
  wait(850)
  expect(frame().props.pointerEvents).toBe('auto')
  const h = pan.mock.calls[0][0]
  const start = pageX => h.onStartShouldSetPanResponderCapture!({ nativeEvent: { pageX } } as any, {} as any)
  const move = (dx, dy, numberActiveTouches = 1) =>
    h.onMoveShouldSetPanResponderCapture!({} as any, { dx, dy, numberActiveTouches } as any)
  start(112)
  expect(move(75, 6)).toBe(false)
  start(10)
  expect(move(75, 6, 2)).toBe(false)
  expect(move(20, 70)).toBe(false)
  expect(move(75, 6)).toBe(true)
  h.onPanResponderRelease!({} as any, { dx: 74, vx: 0.3 } as any)
  expect(navigation.goBack).toHaveBeenCalledTimes(1)
})
