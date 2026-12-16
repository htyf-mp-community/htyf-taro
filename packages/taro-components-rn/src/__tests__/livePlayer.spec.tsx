import { act, render } from '@testing-library/react-native'
import * as React from 'react'
import { AppState, Text } from 'react-native'
import LivePlayer from '../components/LivePlayer'
import { QueryContext, QueryScope } from '../query'
import { MediaWindows } from '../mediaWindows'

jest.mock('../components/RootPortal', () => ({ children }: any) => children)
const host = globalThis as any
const before = host.__DGZ_GLOBAL_CURRENT_MP_CLIENT__
let current: any
let state: (value: string) => void
const snapshot = jest.fn()
const src = 'rtmp://example.invalid/live/demo'
beforeEach(() => {
  current = undefined
  snapshot.mockReset()
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, fn: any) => {
    state = fn
    return { remove: jest.fn() }
  })
  host.__DGZ_GLOBAL_CURRENT_MP_CLIENT__ = {
    miniProgramLivePlayer: React.forwardRef((props: any, ref) => {
      React.useImperativeHandle(ref, () => ({ snapshot }))
      current = props
      return <Text>mock stream</Text>
    })
  }
})
afterEach(() => {
  jest.restoreAllMocks()
  if (before === undefined) delete host.__DGZ_GLOBAL_CURRENT_MP_CLIENT__
  else host.__DGZ_GLOBAL_CURRENT_MP_CLIENT__ = before
})

function mount (props: any = {}) {
  const scope = new QueryScope()
  const page = (opts: any) => <QueryContext.Provider value={scope}>
    <LivePlayer id='demo' src={src} {...opts} />
  </QueryContext.Provider>
  const target = scope.players.locate('demo')
  const screen = render(page(props))
  return { screen, scope, target, replace: (opts: any) => screen.rerender(page(opts)) }
}

it('does not load a stream before play and survives pause, mute, background and explicit stop', () => {
  const { screen, target } = mount()
  expect(current).toBeUndefined()
  act(() => target().play())
  expect(current).toMatchObject({ src, paused: false, muted: false, minCache: 1 })
  act(() => target().pause())
  expect(current.paused).toBe(true)
  act(() => { state('background'); state('active') })
  expect(current.paused).toBe(true)
  act(() => { target().resume(); target().mute() })
  expect(current).toMatchObject({ paused: false, muted: true })
  act(() => state('background'))
  expect(current.paused).toBe(true)
  act(() => state('active'))
  expect(current.paused).toBe(false)
  act(() => target().stop())
  expect(screen.queryByText('mock stream')).toBeNull()
  screen.unmount()
  expect(target).toThrow('component not found')
})

it('uses the native stream events without inventing bitrate or accepting callbacks from a previous source', () => {
  const codes: number[] = []
  const opts = { autoplay: true, onStateChange: (e: any) => codes.push(e.detail.code),
    onNetStatus: jest.fn(), onError: jest.fn() }
  const { replace, screen } = mount(opts)
  const old = current
  act(() => {
    old.onBuffering()
    old.onBuffering()
    old.onPlaying()
    old.onProgress(1050)
    old.onProgress(1200)
    old.onLoad(640, 360)
    old.onLoad(640, 360)
  })
  expect(codes).toEqual([2007, 2004, 2005, 2009])
  expect(opts.onNetStatus.mock.calls[0][0].detail.info).toEqual({ videoWidth: 640, videoHeight: 360 })
  replace({ ...opts, src: 'https://example.invalid/new.flv' })
  act(() => { old.onEnd(); old.onError() })
  expect(opts.onError).not.toHaveBeenCalled()
  act(() => current.onEnd())
  expect(codes.at(-1)).toBe(2006)
  expect(screen.queryByText('mock stream')).toBeNull()
  replace({ ...opts, src: 'file:///denied.mov' })
  expect(codes.at(-1)).toBe(-2301)
  expect(opts.onError).toHaveBeenCalledTimes(1)
  expect(screen.queryByText('mock stream')).toBeNull()
})

it('keeps a single picture per runtime, restores the previous page and reports full screen direction', () => {
  const windows = new MediaWindows()
  const full = jest.fn()
  const first = mount({ autoplay: true, pictureInPictureMode: ['push'], onFullScreenChange: full })
  first.scope.players.windows = windows
  act(() => first.target().fullScreen(true, -90))
  expect(full.mock.calls[0][0].detail).toEqual({ fullScreen: true, direction: -90 })
  expect(() => first.target().fullScreen(true, 17)).toThrow('invalid direction')
  act(() => first.target().fullScreen(false))
  act(() => first.scope.players.visible(false))
  expect(windows.active()).toBe(true)
  expect(current.paused).toBe(false)
  act(() => first.scope.players.visible(true))
  expect(windows.active()).toBe(false)
  const second = mount({ autoplay: true })
  second.scope.players.windows = windows
  act(() => first.target().picture(true))
  act(() => second.target().picture(true))
  expect(first.screen.queryByText('返回页面')).toBeNull()
  expect(second.screen.queryByText('返回页面')).toBeTruthy()
  first.screen.unmount()
  expect(windows.active()).toBe(true)
  second.screen.unmount()
  expect(windows.active()).toBe(false)
})

it('pauses on navigation and rejects a frame completed after the stream changed', async () => {
  const { scope, target, replace } = mount({ autoplay: true })
  act(() => scope.players.visible(false))
  expect(current.paused).toBe(true)
  act(() => scope.players.visible(true))
  expect(current.paused).toBe(false)
  let finish: Function
  snapshot.mockImplementation(() => new Promise(resolve => { finish = resolve }))
  const result = target().snapshot('compressed')
  replace({ autoplay: false, src: 'https://example.invalid/another.flv' })
  finish!({ tempImagePath: 'discard.png' })
  await expect(result).rejects.toThrow('player changed')
})

it('fails explicitly for RTC mode, local paths and unavailable native players', () => {
  const { replace, target, screen } = mount({ mode: 'RTC' })
  expect(() => target().play()).toThrow('unsupported mode')
  replace({ src: 'file:///another-app.mov' })
  expect(() => target().play()).toThrow('invalid src')
  delete host.__DGZ_GLOBAL_CURRENT_MP_CLIENT__
  replace({ src })
  expect(() => target().play()).toThrow('unavailable')
  expect(screen.queryByText('mock stream')).toBeNull()
})
