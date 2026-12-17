import { Unavailable } from '../../../../demos/Unavailable.htyf'
import { useEffect, useRef, useState } from 'react'
import Taro, { useDidHide } from '@tarojs/taro'
import { Button, Input, Text, View } from '@tarojs/components'

export default function DirectPanel () {
  const available = Taro.canIUse('setEnable1v1Chat') && Taro.canIUse('join1v1Chat')
  const [listening, setListening] = useState(false)
  const [self, setSelf] = useState('')
  const [other, setOther] = useState('')
  const [nickname, setNickname] = useState('')
  const [busy, wait] = useState(false)
  const [status, show] = useState('接听方先开启来电。双方须使用业务服务分配的身份。')
  const version = useRef(0)
  const enabled = useRef(false)
  const close = () => {
    ++version.current
    if (enabled.current) void Taro.setEnable1v1Chat({ enable: false }).catch(() => {})
    enabled.current = false
  }
  useEffect(() => close, [])
  useDidHide(() => {
    close()
    setListening(false)
    setSelf('')
    setOther('')
    setNickname('')
    wait(false)
    show('来电已关闭')
  })
  if (!available) return <Unavailable title='双人通话' reason='当前宿主未开通双人通话或账号未登录。' labels={['开启来电', '发起语音通话', '发起视频通话']} />
  const toggle = async () => {
    const task = ++version.current
    wait(true)
    enabled.current = true
    try {
      await Taro.setEnable1v1Chat({ enable: !listening, backgroundType: 3, minWindowType: 1 })
      if (version.current !== task) return
      enabled.current = !listening
      setListening(!listening)
      show(listening ? '来电已关闭' : '已允许前台来电')
    } catch (e) {
      if (version.current !== task) return
      enabled.current = listening
      show((e as { errMsg: string }).errMsg)
    } finally { if (version.current === task) wait(false) }
  }
  const dial = async (roomType: 'voice' | 'video') => {
    const task = ++version.current
    wait(true)
    show('等待对方接听')
    try {
      await Taro.join1v1Chat({
        caller: { openid: self, nickname: '我' }, listener: { openid: other, nickname },
        roomType, backgroundType: 3, minWindowType: 1, disableSwitchVoice: false,
      })
      if (version.current === task) show('已接通过一次双人通话，挂断请使用通话窗口。')
    } catch (e) {
      if (version.current === task) show((e as { errMsg: string }).errMsg)
    } finally { if (version.current === task) wait(false) }
  }
  const disabled = busy || !self || !other || !nickname || self === other
  return <View className='page-section'>
    <View>双人实时通话</View>
    <Text>{status}</Text>
    <Button disabled={busy} onClick={toggle}>{listening ? '关闭来电' : '开启来电'}</Button>
    <Input maxlength={128} placeholder='我的 openid' value={self} onInput={e => setSelf(e.detail.value.trim())} />
    <Input maxlength={128} placeholder='对方 openid' value={other} onInput={e => setOther(e.detail.value.trim())} />
    <Input maxlength={128} placeholder='对方昵称' value={nickname} onInput={e => setNickname(e.detail.value.trim())} />
    <Button disabled={disabled} onClick={() => dial('voice')}>发起语音通话</Button>
    <Button disabled={disabled} onClick={() => dial('video')}>发起视频通话</Button>
  </View>
}
