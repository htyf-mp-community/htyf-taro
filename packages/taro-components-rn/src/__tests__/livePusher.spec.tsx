import { act, render } from '@testing-library/react-native'
import * as React from 'react'
import LivePusher from '../components/LivePusher'
import { QueryContext, QueryScope } from '../query'

const host = globalThis as any
const previous = host.__DGZ_GLOBAL_CURRENT_MP_CLIENT__
const urls: string[] = []
const command = jest.fn(async (method: string) => ({}))
let native: any
beforeEach(() => {
  urls.length = 0
  command.mockClear()
  host.__DGZ_GLOBAL_CURRENT_MP_CLIENT__ = {
    miniProgramLivePusher: React.forwardRef((props: any, ref) => {
      native = props
      React.useImperativeHandle(ref, () => ({ command }))
      React.useLayoutEffect(() => { urls.push(props.url) }, [])
      return null
    })
  }
})
afterEach(() => {
  if (previous === undefined) delete host.__DGZ_GLOBAL_CURRENT_MP_CLIENT__
  else host.__DGZ_GLOBAL_CURRENT_MP_CLIENT__ = previous
})

it('stops on blur, never silently resumes and isolates old events after the destination changes', async () => {
  const page = new QueryScope()
  const onStateChange = jest.fn()
  const onNetStatus = jest.fn()
  const onError = jest.fn()
  const panel = (url: string) => <QueryContext.Provider value={page}>
    <LivePusher url={url} mode='HD' onStateChange={onStateChange} onNetStatus={onNetStatus} onError={onError} />
  </QueryContext.Provider>
  const a = 'rtmp://example.invalid/live/a'
  const b = 'rtmp://example.invalid/live/b'
  const screen = render(panel(a))
  expect(command).not.toHaveBeenCalled()
  const first = native
  await page.players.publisher().command('start')
  first.onStatus(1002)
  first.onStats({ videoFPS: 20 })
  expect(onStateChange.mock.calls[0][0].detail).toEqual({ code: 1002 })
  expect(onNetStatus.mock.calls[0][0].detail.info.videoFPS).toBe(20)
  act(() => page.players.visible(false))
  expect(command).toHaveBeenLastCalledWith('stop')
  expect(() => page.players.publisher()).toThrow('inactive page')
  act(() => page.players.visible(true))
  expect(command).toHaveBeenCalledTimes(2)
  screen.rerender(panel(b))
  first.onFailure(-1307, 'network')
  expect(onError).not.toHaveBeenCalled()
  native.onFailure(-1301, 'camera')
  expect(onError.mock.calls[0][0].detail.errCode).toBe(-1301)
  expect(urls).toEqual([a, b])
  screen.unmount()
  expect(() => page.players.publisher()).toThrow('expected one')
})

it('only auto-starts a unique publisher and releases it when the page is disposed', async () => {
  const page = new QueryScope()
  const screen = render(<QueryContext.Provider value={page}>
    <LivePusher autopush mode='SD' />
  </QueryContext.Provider>)
  await act(async () => {})
  expect(command).toHaveBeenCalledWith('start', undefined)
  screen.rerender(<QueryContext.Provider value={page}>
    <LivePusher autopush mode='SD' />
    <LivePusher autopush mode='SD' />
  </QueryContext.Provider>)
  await act(async () => {})
  expect(() => page.players.publisher()).toThrow('expected one')
  expect(command.mock.calls.filter(([name]) => name === 'start')).toHaveLength(1)
  page.players.dispose()
  expect(command).toHaveBeenLastCalledWith('stop')
  screen.unmount()
})
