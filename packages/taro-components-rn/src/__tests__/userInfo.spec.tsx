import { act, fireEvent, render } from '@testing-library/react-native'
import { Image } from 'react-native'
import * as React from 'react'
import Button from '../components/Button'
import Input from '../components/Input'
import OpenData from '../components/OpenData'

const host = globalThis as any
const previous = host.__DGZ_GLOBAL_CURRENT_MP_CLIENT__
afterEach(() => {
  if (previous) host.__DGZ_GLOBAL_CURRENT_MP_CLIENT__ = previous
  else delete host.__DGZ_GLOBAL_CURRENT_MP_CLIENT__
})

it('routes one press through the tap handler and keeps native profile events separate', async () => {
  const events: string[] = []
  const onGetUserInfo = jest.fn()
  const getUserInfo = jest.fn(async () => ({ userInfo: { nickName: '微信用户' }, errMsg: 'getUserInfo:ok' }))
  host.__DGZ_GLOBAL_CURRENT_MP_CLIENT__ = {
    miniProgramUser: { getUserInfo },
    dispatchMiniProgramTap (fn: () => void) { events.push('start'); fn(); events.push('end') }
  }
  const view = render(<Button openType='getUserInfo' id='read' data-origin='settings' lang='zh_TW'
    onClick={() => events.push('click')} onGetUserInfo={onGetUserInfo}>read</Button>)
  await act(async () => { fireEvent.press(view.getByText('read')) })
  expect(events).toEqual(['start', 'click', 'end'])
  expect(getUserInfo).toHaveBeenCalledWith('zh_TW')
  expect(onGetUserInfo.mock.calls[0][0]).toMatchObject({
    type: 'getuserinfo', currentTarget: { id: 'read', dataset: { origin: 'settings' } },
    detail: { userInfo: { nickName: '微信用户' } }
  })
})

it('delivers the picked temporary avatar, handles cancellation and ignores completion after unmount', async () => {
  const chooseAvatar = jest.fn()
    .mockResolvedValueOnce({ avatarUrl: 'file:///picked', errMsg: 'chooseAvatar:ok' })
    .mockRejectedValueOnce(Error('cancel'))
    .mockResolvedValueOnce({ avatarUrl: 'file:///stale' })
  const picked = jest.fn()
  host.__DGZ_GLOBAL_CURRENT_MP_CLIENT__ = { miniProgramUser: { chooseAvatar } }
  const view = render(<Button openType='chooseAvatar' onChooseAvatar={picked}>choose</Button>)
  for (let n = 0; n < 2; n++) await act(async () => { fireEvent.press(view.getByText('choose')) })
  expect(picked.mock.calls[0][0]).toMatchObject({ type: 'chooseavatar', detail: { avatarUrl: 'file:///picked' } })
  expect(picked.mock.calls[1][0].detail).toEqual({ errMsg: 'chooseAvatar:fail cancel' })
  fireEvent.press(view.getByText('choose'))
  view.unmount()
  await act(async () => {})
  expect(picked).toHaveBeenCalledTimes(2)
})

it('preserves explicit nickname entry and the ordinary input event', () => {
  const onInput = jest.fn()
  const view = render(<Input type='nickname' placeholder='name' onInput={onInput} />)
  const input = view.getByPlaceholderText('name')
  expect(input.props.keyboardType).toBe('default')
  fireEvent.changeText(input, '小红')
  expect(onInput.mock.calls[0][0].detail.value).toBe('小红')
})

it('displays anonymous OpenData, handles missing fields once and ignores outdated group lookups', async () => {
  let finish!: (value: string) => void
  let change!: () => void
  const onError = jest.fn()
  host.__DGZ_GLOBAL_CURRENT_MP_CLIENT__ = { miniProgramUser: {
    onAccountChange (fn: () => void) { change = fn },
    async openData (type: string, lang: string, id?: string) {
      if (type === 'userNickName') return '微信用户'
      if (type === 'userAvatarUrl') return 'data:image/png;base64,AAA'
      if (id === 'previous') return new Promise(resolve => { finish = resolve })
      if (id === 'current') return '群名'
      return ''
    }
  } }
  const view = render(<OpenData type='userNickName' />)
  await act(async () => {})
  expect(view.getByText('微信用户')).toBeTruthy()
  await act(async () => { view.rerender(<OpenData type='userAvatarUrl' />) })
  expect(view.UNSAFE_getByType(Image).props.source.uri).toMatch(/^data:image/)
  await act(async () => { view.rerender(<OpenData id='city' type='userCity' defaultText='未知' onError={onError} />) })
  expect(view.getByText('未知')).toBeTruthy()
  expect(onError).toHaveBeenCalledTimes(1)
  expect(onError.mock.calls[0][0]).toMatchObject({ type: 'error', target: { id: 'city' } })
  await act(async () => { view.rerender(<OpenData type='groupName' openGid='previous' />) })
  await act(async () => { view.rerender(<OpenData type='groupName' openGid='current' defaultText='无群名' />) })
  await act(async () => { finish('迟到') })
  expect(view.getByText('群名')).toBeTruthy()
  act(() => change())
  expect(view.getByText('无群名')).toBeTruthy()
})
