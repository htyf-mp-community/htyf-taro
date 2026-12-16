import { act, render } from '@testing-library/react-native'
import * as React from 'react'
import { AppState, Text } from 'react-native'
import { Ad, AdCustom } from '../components/Ad'

const host = globalThis as any
const saved = host.__DGZ_GLOBAL_CURRENT_MP_CLIENT__
let creatives: any[] = []

beforeEach(() => {
  creatives = []
  host.__DGZ_GLOBAL_CURRENT_MP_CLIENT__ = {
    taro: { canIUse: (name: string) => ['ad.ad-type.banner', 'ad-custom'].includes(name) },
    miniProgramInlineAd (props: any) {
      creatives.push(props)
      return <Text>{props.unitId}</Text>
    }
  }
})

afterEach(() => {
  jest.useRealTimers()
  jest.restoreAllMocks()
  if (saved === undefined) delete host.__DGZ_GLOBAL_CURRENT_MP_CLIENT__
  else host.__DGZ_GLOBAL_CURRENT_MP_CLIENT__ = saved
})

it('keeps unit ids, datasets, load and close events scoped to the current creative', () => {
  const load = jest.fn(), close = jest.fn()
  const { getByText, queryByText, rerender } = render(<Ad id='first' unitId='banner' data-row='5' onLoad={load} onClose={close} />)
  getByText('banner')
  const old = creatives[0]
  expect(old.format).toBe('banner')
  act(() => { old.onLoad(); old.onLoad() })
  expect(load).toHaveBeenCalledTimes(1)
  expect(load).toHaveBeenCalledWith(expect.objectContaining({ type: 'load', target: { id: 'first', dataset: { row: '5' } } }))
  rerender(<Ad unitId='other' onClose={close} />)
  act(() => old.onClose())
  expect(close).not.toHaveBeenCalled()
  const next = creatives.at(-1)
  act(() => { next.onClose(); next.onClose() })
  expect(close).toHaveBeenCalledTimes(1)
  expect(queryByText('other')).toBeNull()
})

it('uses the host custom component and forwards only live errors', () => {
  const error = jest.fn()
  const { rerender, unmount } = render(<AdCustom unitId='native' onError={error} />)
  expect(creatives[0].format).toBe('custom')
  act(() => creatives[0].onError({ errCode: 1004, errMsg: 'no fill' }))
  expect(error.mock.calls[0][0].detail).toEqual({errCode: 1004, errMsg: 'no fill'})
  rerender(<Ad unitId='video' adType='video' onError={error} />)
  expect(error.mock.calls[1][0].detail.errCode).toBe(1004)
  rerender(<Ad unitId='' onError={error} />)
  expect(error.mock.calls[2][0].detail.errCode).toBe(1002)
  unmount()
  act(() => creatives[0].onError({errCode: 1003}))
  expect(error).toHaveBeenCalledTimes(3)
})

it('refreshes only at supported foreground intervals and stops on unmount', () => {
  jest.useFakeTimers()
  const previous = AppState.currentState
  try {
    AppState.currentState = 'active'
    const view = render(<Ad unitId='banner' adIntervals={29} />)
    act(() => { jest.advanceTimersByTime(60000) })
    expect(creatives).toHaveLength(1)
    view.rerender(<Ad unitId='banner' adIntervals={30} />)
    const count = creatives.length
    AppState.currentState = 'background'
    act(() => { jest.advanceTimersByTime(30000) })
    expect(creatives).toHaveLength(count)
    AppState.currentState = 'active'
    act(() => { jest.advanceTimersByTime(30000) })
    expect(creatives).toHaveLength(count + 1)
    view.unmount()
    act(() => { jest.advanceTimersByTime(60000) })
    expect(creatives).toHaveLength(count + 1)
  } finally { AppState.currentState = previous }
})
