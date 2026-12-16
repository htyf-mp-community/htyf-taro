import { act, render } from '@testing-library/react-native'
import * as React from 'react'
import Navigator from '../components/Navigator'
import View from '../components/View'

const host = globalThis as any
const saved = host.__DGZ_GLOBAL_CURRENT_MP_CLIENT__
afterEach(() => {
  if (saved === undefined) delete host.__DGZ_GLOBAL_CURRENT_MP_CLIENT__
  else host.__DGZ_GLOBAL_CURRENT_MP_CLIENT__ = saved
})

it('opens the target app on click without forwarding launch data to the native view', async () => {
  const calls: any[] = []
  const open = jest.fn(async () => ({ errMsg: 'navigateToMiniProgram:ok' }))
  host.__DGZ_GLOBAL_CURRENT_MP_CLIENT__ = { taro: { navigateToMiniProgram: open } }
  const log = (e: any) => calls.push([e.type, e.detail?.errMsg])
  const screen = render(<Navigator target='miniProgram' appId='child' version='trial' path='list?a=1'
    extraData={{ id: 3 }} onSuccess={log} onFail={log} onComplete={log} onClick={log}>open</Navigator>)
  const view = screen.UNSAFE_getByType(View)
  expect(view.props.extraData).toBeUndefined()
  await act(async () => { await view.props.onClick({ type: 'tap' }) })
  expect(open).toHaveBeenCalledWith(expect.objectContaining({ appId: 'child', path: 'list?a=1', envVersion: 'trial', extraData: { id: 3 } }))
  expect(calls).toEqual([['tap', undefined], ['success', 'navigateToMiniProgram:ok'], ['complete', 'navigateToMiniProgram:ok']])
})

it('delivers fail then complete on a denied return and routes exit to the host', async () => {
  const back = jest.fn().mockRejectedValue({ errMsg: 'navigateBackMiniProgram:fail no referrer' })
  const exit = jest.fn().mockResolvedValue({ errMsg: 'exitMiniProgram:ok' })
  host.__DGZ_GLOBAL_CURRENT_MP_CLIENT__ = { taro: { navigateBackMiniProgram: back, exitMiniProgram: exit } }
  const calls: string[] = []
  const log = (e: any) => calls.push(e.type)
  const screen = render(<Navigator target='miniProgram' openType='navigateBack' extraData={{ done: 1 }}
    onSuccess={log} onFail={log} onComplete={log}>back</Navigator>)
  const press = () => act(async () => { await screen.UNSAFE_getByType(View).props.onClick({}) })
  await press()
  expect(back).toHaveBeenCalledWith({ extraData: { done: 1 } })
  expect(calls).toEqual(['fail', 'complete'])
  screen.rerender(<Navigator target='miniProgram' openType='exit'>exit</Navigator>)
  await press()
  expect(exit).toHaveBeenCalledTimes(1)
})
