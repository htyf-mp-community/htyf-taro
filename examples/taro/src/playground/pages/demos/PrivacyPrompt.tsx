import { useEffect, useState } from 'react'
import Taro from '@tarojs/taro'
import { Button, RootPortal, Text, View } from '@tarojs/components'

type Request = Parameters<Taro.onNeedPrivacyAuthorization.Listener>
let prompt: ((request: Request) => void) | undefined

// No offNeedPrivacyAuthorization exists. Once enabled, handle requests across pages.
export function enablePrompt() {
  if (!prompt) throw Error('应用尚未就绪')
  Taro.onNeedPrivacyAuthorization((resolve, info) => {
    if (prompt) prompt([resolve, info])
    else resolve({ event: 'disagree' })
  })
  return '已开启。需要授权时将展示自定义提示。'
}

export default function PrivacyPrompt() {
  const [pending, set] = useState<Request>()
  useEffect(() => {
    prompt = set
    return () => { prompt = undefined }
  }, [])
  if (!pending) return null
  const [resolve, info] = pending
  function finish(agree: boolean) {
    resolve(agree ? { event: 'agree', buttonId: 'demo-agree' } : { event: 'disagree' })
    set(undefined)
  }
  return <RootPortal>
    <View style={{ position: 'absolute', left: 20, right: 20, top: 180, backgroundColor: 'white', padding: 24 }}>
      <Text>「{info.referrer}」需要隐私授权，请阅读宿主隐私说明后决定。</Text>
      <Button id='demo-agree' openType='agreePrivacyAuthorization' onAgreePrivacyAuthorization={() => finish(true)}>查看并确认</Button>
      <Button onClick={() => finish(false)}>暂不同意</Button>
    </View>
  </RootPortal>
}
