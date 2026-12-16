import React from 'react'
import { Text } from 'react-native'
import { fireEvent, render } from '@testing-library/react-native'
import { ChannelLive, ChannelVideo, OfficialAccount, FunctionalPageNavigator } from '../components/WeChat'

const host = globalThis as any
const previous = host.__DGZ_GLOBAL_CURRENT_MP_CLIENT__
afterEach(() => {
  if (previous === undefined) delete host.__DGZ_GLOBAL_CURRENT_MP_CLIENT__
  else host.__DGZ_GLOBAL_CURRENT_MP_CLIENT__ = previous
})

it('does not fake channel or account content and delivers the corresponding failure event once', () => {
  host.__DGZ_GLOBAL_CURRENT_MP_CLIENT__ = {}
  const onError = jest.fn()
  const view = render(<OfficialAccount id='account' data-zone='footer' onError={onError} />)
  view.rerender(<OfficialAccount id='account' onError={onError} />)
  expect(onError).toHaveBeenCalledTimes(1)
  expect(onError.mock.calls[0][0]).toMatchObject({
    type: 'error', detail: { status: 4, errMsg: 'official-account:fail not supported' },
    target: { id: 'account', dataset: { zone: 'footer' } }
  })
  expect(view.toJSON()).toBeNull()
  view.unmount()
  const video = render(<ChannelVideo feedId='a' finderUserName='b' onError={onError} />)
  expect(onError.mock.calls[1][0].detail.errMsg).toBe('channel-video:fail not supported')
  video.unmount()
  expect(render(<ChannelLive feedId='f' finderUserName='u' />).toJSON()).toBeNull()
})

it('reports unavailable functional pages on user action only', () => {
  host.__DGZ_GLOBAL_CURRENT_MP_CLIENT__ = {}
  const onFail = jest.fn()
  const view = render(<FunctionalPageNavigator onFail={onFail}><Text>打开</Text></FunctionalPageNavigator>)
  expect(onFail).not.toHaveBeenCalled()
  fireEvent.press(view.getByText('打开'))
  expect(onFail.mock.calls[0][0].detail.errMsg).toBe('functional-page-navigator:fail not supported')
})

it('keeps the registered host renderer and forwards props across window changes', () => {
  const renderers = {
    ChannelVideo: (props: any) => <Text>{props.feedId}</Text>,
    ChannelLive: (props: any) => <Text>{props.finderUserName}</Text>,
    OfficialAccount: () => <Text>account</Text>,
    FunctionalPageNavigator: (props: any) => <Text>{props.name}</Text>
  }
  host.__DGZ_GLOBAL_CURRENT_MP_CLIENT__ = { miniProgramWeChatComponents: renderers }
  const tree = (id: string) => <>
    <ChannelVideo feedId={id} finderUserName='author' />
    <ChannelLive feedId='live' finderUserName='stream' />
    <OfficialAccount />
    <FunctionalPageNavigator name='loginAndGetUserInfo' />
  </>
  const view = render(tree('first'))
  expect(view.getByText('first')).toBeTruthy()
  host.__DGZ_GLOBAL_CURRENT_MP_CLIENT__ = {}
  view.rerender(tree('second'))
  for (const expected of ['second', 'stream', 'account', 'loginAndGetUserInfo']) {
    expect(view.getByText(expected)).toBeTruthy()
  }
})
