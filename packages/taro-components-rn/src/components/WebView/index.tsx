/**
 * ✔ src
 * ✔ onMessage(bindmessage)
 * ✔ onLoad(bindload)
 * ✔ onError(binderror)
 *
 * 注意：onMessage 每次调用都会执行（小程序在特定时机触发），RN WebView 调用 window.postMessage 只接收一个字符串参数
 */

import * as React from 'react'
import { Platform } from 'react-native'
import {
  WebView
} from 'react-native-webview'

import { QueryContext } from '../../query'
import { noop } from '../../utils'
import { WebViewProps } from './PropsType'

const _WebView: React.FC<WebViewProps> = ({
  style,
  src,
  onMessage = noop,
  onLoad = noop,
  onError = noop,
}) => {
  const scope = React.useContext(QueryContext)
  const entry = React.useMemo(() => ({ url: src || '' }), [src])
  // WKWebView treats a hostless URI as a file in the native wrapper. Only
  // actual file URLs can use that path. An empty page uses inline HTML.
  const blank = Platform.OS === 'ios' && (!src || src === 'about:blank')
  const invalid = Platform.OS === 'ios' && !blank && !/^(?:https?:\/\/[^/?#\s]+|file:\/\/)/i.test(src)
  const report = React.useRef(onError)
  report.current = onError
  React.useLayoutEffect(() => invalid ? undefined : scope?.registerWebview(entry), [scope, entry, invalid])
  React.useEffect(() => {
    if (invalid) report.current({ detail: { src } })
  }, [src, invalid])
  if (invalid) return null
  return (
    <WebView
      source={blank ? { html: '<!doctype html>', baseUrl: 'about:blank' } : { uri: src }}
      onNavigationStateChange={({ url }) => {
        if (url) entry.url = url
      }}
      onMessage={(event) => {
        onMessage({
          detail: {
            data: [event.nativeEvent.data]
          }
        })
      }}
      onLoad={() => {
        onLoad({
          detail: { src }
        })
      }}
      onError={() => {
        onError({
          detail: { src }
        })
      }}
      style={style as Record<string, unknown>}
    />
  )
}

_WebView.displayName = '_WebView'

export default _WebView
