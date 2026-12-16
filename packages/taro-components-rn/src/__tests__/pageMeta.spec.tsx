import React from 'react'
import { Dimensions, Text } from 'react-native'
import { render } from '@testing-library/react-native'
import PageMeta, { PageMetaContext, type PageMetaHost } from '../components/PageMeta'

it('applies px and rpx page styles without a layout wrapper and resets them when removed', () => {
  const host: PageMetaHost = { appearance: jest.fn(), listen: () => jest.fn(), scroll: jest.fn() }
  const screen = render(<PageMetaContext.Provider value={host}>
    <PageMeta backgroundColor='#fff' backgroundTextStyle='dark'
      pageStyle='padding: 20px; padding-top: 375rpx; min-height: 100%; overflow: hidden'>
      <Text>child</Text>
    </PageMeta>
  </PageMetaContext.Provider>)
  expect(screen.getByText('child')).toBeTruthy()
  expect(host.appearance).toHaveBeenCalledWith({
    backgroundColor: '#fff', backgroundTextStyle: 'dark', scrollEnabled: false,
    rootStyle: { padding: 20, paddingTop: Dimensions.get('window').width / 2, minHeight: '100%' }
  })
  screen.unmount()
  expect(host.appearance).toHaveBeenLastCalledWith({})
})

it('forwards page events to current callbacks and cancels motion on detach', () => {
  const cancel = jest.fn(), unsubscribe = jest.fn(), onResize = jest.fn(), onScroll = jest.fn(), onScrollDone = jest.fn()
  const listen = jest.fn(() => unsubscribe), scroll = jest.fn(() => cancel)
  const host: PageMetaHost = { appearance: jest.fn(), listen, scroll }
  const ui = (callback: jest.Mock) => <PageMetaContext.Provider value={host}>
    <PageMeta id='meta' scrollTop='750rpx' scrollDuration={65} onScroll={callback}
      onResize={onResize} onScrollDone={onScrollDone} />
  </PageMetaContext.Provider>
  const screen = render(ui(jest.fn()))
  screen.rerender(ui(onScroll))
  expect(scroll).toHaveBeenCalledTimes(1)
  expect(scroll).toHaveBeenCalledWith(Dimensions.get('window').width, 65, expect.any(Function))
  const emit = listen.mock.calls[0][0]
  emit('scroll', { scrollTop: 15 })
  expect(onScroll).toHaveBeenCalledWith(expect.objectContaining({ detail: { scrollTop: 15 }, type: 'scroll' }))
  emit('resize', { size: { windowWidth: 390 } })
  expect(onResize).toHaveBeenCalledWith(expect.objectContaining({ detail: { size: { windowWidth: 390 } } }))
  scroll.mock.calls[0][2]()
  expect(onScrollDone).toHaveBeenCalledWith(expect.objectContaining({ type: 'scrolldone' }))
  screen.unmount()
  expect(cancel).toHaveBeenCalledTimes(1)
  expect(unsubscribe).toHaveBeenCalledTimes(1)
})
