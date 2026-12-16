import * as React from 'react'
import { StyleProp, View, ViewStyle } from 'react-native'
import { WebView } from 'react-native-webview'
import { useQueryNode } from '../../query'
import { canvasFiles } from '../Canvas/surface'
import { getWxAppEvent } from '../hooks/useClickable'
import { createEditorController } from './controller'

const events = { ready: 'onReady', input: 'onInput', focus: 'onFocus', blur: 'onBlur', statuschange: 'onStatusChange', error: 'onError' } as const
type Props = {
  id?: string, className?: string, style?: StyleProp<ViewStyle>, testID?: string
  placeholder?: string, readOnly?: boolean, showImgSize?: boolean, showImgToolbar?: boolean, showImgResize?: boolean
} & Partial<Record<typeof events[keyof typeof events], (event: Omit<ReturnType<typeof getWxAppEvent>, 'detail'> & { detail: any }) => void>>

export default function Editor (props: Props) {
  const { id, style, testID, placeholder, readOnly, showImgSize, showImgToolbar, showImgResize } = props
  const web = React.useRef<WebView<{}>>(null)
  const source = React.useMemo(() => ({ html: require('./document') as string }), [])
  const loaded = React.useRef(false)
  const send = React.useCallback((message: object) => {
    if (!web.current) throw new Error('editor unavailable')
    const json = JSON.stringify(message).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')
    web.current.injectJavaScript('window.__htyfEditorReceive(' + json + ');true;')
  }, [])
  const controller = React.useMemo(() => createEditorController(send, canvasFiles().readBase64), [send])
  const ref = useQueryNode<View>(props, undefined, undefined, controller.context)
  const configure = React.useCallback(() => {
    if (loaded.current) send({ name: 'configure', options: { placeholder, readOnly, showImgSize, showImgToolbar, showImgResize } })
  }, [send, placeholder, readOnly, showImgSize, showImgToolbar, showImgResize])
  React.useEffect(configure, [configure])
  const mounted = React.useRef(false)
  React.useLayoutEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      // React StrictMode remounts effects synchronously on the same instance.
      void Promise.resolve().then(() => { if (!mounted.current) controller.release() })
    }
  }, [controller])
  function emit (type: keyof typeof events, detail: object) {
    props[events[type]]?.({ ...getWxAppEvent(undefined, props, type), detail })
  }
  function failure (message: string) {
    loaded.current = false
    controller.release(message)
    emit('error', { errMsg: 'editor:fail ' + message })
  }
  function receive (data: string) {
    let message
    try { message = JSON.parse(data) } catch { return }
    if (!message || !mounted.current) return
    const { type, id, error, detail } = message
    if (type === 'loaded') {
      loaded.current = true
      configure()
    } else if (type === 'result') controller.finish(id, detail, error)
    else if (type === 'error') failure(error)
    else if (type === 'ready') {
      if (controller.start()) emit('ready', {})
    } else if (Object.prototype.hasOwnProperty.call(events, type)) emit(type, detail)
  }
  return <View ref={ref} collapsable={false} nativeID={id} testID={testID}
    style={[{ width: '100%', height: 300, overflow: 'hidden' }, style]}>
    <WebView<{}> ref={web} source={source} originWhitelist={['*']}
      onShouldStartLoadWithRequest={request => request.url === 'about:blank' || request.url === ''}
      allowFileAccess={false} allowFileAccessFromFileURLs={false} allowUniversalAccessFromFileURLs={false}
      mixedContentMode='never' setSupportMultipleWindows={false} domStorageEnabled={false}
      keyboardDisplayRequiresUserAction={false}
      onMessage={event => receive(event.nativeEvent.data)}
      onError={event => failure(event.nativeEvent.description)}
      onContentProcessDidTerminate={() => failure('content process terminated')}
      onRenderProcessGone={() => failure('render process terminated')}
    />
  </View>
}
