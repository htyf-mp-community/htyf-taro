import * as React from 'react'
import { render } from '@testing-library/react-native'
import { WebView as NativeWebView } from 'react-native-webview'
import WebView from '../components/WebView'
import { QueryContext, QueryScope } from '../query'

it('exposes the latest URL only to the owning page and forgets stale native navigation events', () => {
  const scope = new QueryScope()
  const other = new QueryScope()
  const tree = (src: string, visible: boolean) => <QueryContext.Provider value={scope}>
    <WebView src={src} />
    {visible && <WebView src='https://second.example/' />}
  </QueryContext.Provider>
  const { UNSAFE_getAllByType, rerender, unmount } = render(tree('https://example.test/', true))
  const [first, second] = UNSAFE_getAllByType(NativeWebView)
  const before = first.props.onNavigationStateChange
  const later = second.props.onNavigationStateChange
  before({ url: 'https://example.test/page?id=7' })
  later({ url: 'https://second.example/current' })
  expect(scope.webviewUrl()).toBe('https://second.example/current')
  expect(other.webviewUrl()).toBe('')
  rerender(tree('https://example.test/', false))
  later({ url: 'https://second.example/stale' })
  expect(scope.webviewUrl()).toBe('https://example.test/page?id=7')
  rerender(tree('https://replacement.example/', false))
  before({ url: 'https://example.test/stale' })
  expect(scope.webviewUrl()).toBe('https://replacement.example/')
  unmount()
  expect(scope.webviewUrl()).toBe('')
  scope.dispose()
  other.dispose()
})

it('uses inline HTML for about:blank and never passes a hostless non-file URL to WKWebView', () => {
  const fail = jest.fn()
  const { UNSAFE_getByType, UNSAFE_queryByType, rerender } = render(<WebView src='about:blank' onError={fail} />)
  expect(UNSAFE_getByType(NativeWebView).props.source).toEqual({ html: '<!doctype html>', baseUrl: 'about:blank' })
  rerender(<WebView src='about:invalid' onError={fail} />)
  expect(UNSAFE_queryByType(NativeWebView)).toBeNull()
  expect(fail).toHaveBeenCalledWith({ detail: { src: 'about:invalid' } })
  rerender(<WebView src='https://example.test/' onError={fail} />)
  expect(UNSAFE_getByType(NativeWebView).props.source.uri).toBe('https://example.test/')
})
