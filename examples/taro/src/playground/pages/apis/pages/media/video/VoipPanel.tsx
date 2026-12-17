import { Unavailable } from '../../../../demos/Unavailable.htyf'
import { useEffect, useRef, useState } from 'react'
import Taro, { useDidHide } from '@tarojs/taro'
import { Button, Input, Text, View, VoipRoom } from '@tarojs/components'

type Ticket = {
  openId: string
  groupId: string
  timeStamp: number
  nonceStr: string
  signature: string
  roomType: 'voice' | 'video'
}

export default function VoipPanel () {
  const available = Taro.canIUse('joinVoIPChat')
  const [ticket, setTicket] = useState('')
  const [members, setMembers] = useState<string[]>([])
  const [speakers, setSpeakers] = useState<string[]>([])
  const [videos, setVideos] = useState<string[]>([])
  const [message, show] = useState('请粘贴业务服务签发的一次性入房凭证。')
  const [muted, mute] = useState(false)
  const [busy, wait] = useState(false)
  const [back, setBack] = useState(false)
  const active = useRef<{ openId: string, video: boolean } | null>(null)
  const reset = (message: string) => {
    active.current = null
    setMembers([])
    setSpeakers([])
    setVideos([])
    mute(false)
    wait(false)
    setBack(false)
    show(message)
  }
  const leave = () => {
    if (!active.current) return
    reset('已退出通话')
    void Taro.exitVoIPChat({}).catch(() => {})
  }
  useDidHide(() => { setTicket(''); leave() })
  useEffect(() => {
    if (!available) return
    const changed = ({ openIdList }: { openIdList: string[] }) => { if (active.current) setMembers(openIdList) }
    const talking = ({ openIdList }: { openIdList: string[] }) => { if (active.current) setSpeakers(openIdList) }
    const interrupted = () => { if (active.current) reset('通话已中断') }
    const streams = ({ openIdList }: { openIdList: string[] }) => {
      const job = active.current
      if (!job?.video) return
      const others = openIdList.filter((id: string) => id !== job.openId)
      setVideos(others)
      void Taro.subscribeVoIPVideoMembers({ openIdList: others }).catch(() => {
        if (active.current === job) show('订阅视频失败')
      })
    }
    Taro.onVoIPChatMembersChanged(changed)
    Taro.onVoIPChatSpeakersChanged(talking)
    Taro.onVoIPChatInterrupted(interrupted)
    Taro.onVoIPVideoMembersChanged(streams)
    return () => {
      Taro.offVoIPChatMembersChanged(changed)
      Taro.offVoIPChatSpeakersChanged(talking)
      Taro.offVoIPChatInterrupted(interrupted)
      Taro.offVoIPVideoMembersChanged(streams)
      if (active.current) {
        active.current = null
        void Taro.exitVoIPChat({}).catch(() => {})
      }
    }
  }, [available])
  if (!available) return <Unavailable title='多人通话' reason='需要宿主配置房间服务及入房凭证。入房后才能接收成员、视频、发言和打断事件。' labels={['加入通话', '监听房间事件', '订阅成员视频', '切换通话摄像头', '通话静音', '退出通话']} />
  const enter = async () => {
    if (active.current) return
    let data: Ticket
    try {
      data = JSON.parse(ticket)
      if (!data.openId || !data.signature || !['voice', 'video'].includes(data.roomType)) throw Error()
    } catch { show('请检查一次性凭证的格式'); return }
    const { openId, roomType, groupId, timeStamp, nonceStr, signature } = data
    const job = { openId, video: roomType === 'video' }
    active.current = job
    setTicket('')
    wait(true)
    show('正在加入房间')
    try {
      const result = await Taro.joinVoIPChat({ groupId, timeStamp, nonceStr, signature, roomType })
      if (active.current !== job) return
      if (!('openIdList' in result) || !result.openIdList.includes(openId)) { leave(); show('请检查当前用户身份'); return }
      setMembers(result.openIdList)
      show(job.video ? '视频通话中' : '语音通话中')
      wait(false)
    } catch (e) { if (active.current === job) reset((e as { errMsg: string }).errMsg) }
  }
  const toggle = async () => {
    const job = active.current
    wait(true)
    try {
      await Taro.updateVoIPChatMuteConfig({ muteConfig: { muteMicrophone: !muted } })
      if (active.current === job) mute(!muted)
    } catch { if (active.current === job) show('调整麦克风失败') }
    finally { if (active.current === job) wait(false) }
  }
  return <View className='page-section'>
    <View>多人实时通话</View>
    <Text>{message}</Text>
    {!active.current && <>
      <Input password maxlength={4096} placeholder='一次性入房凭证 JSON' value={ticket}
        onInput={e => setTicket(e.detail.value.trim())} />
      <Button disabled={busy || !ticket} onClick={enter}>加入通话</Button>
    </>}
    {!!members.length && <>
      <Text>{'房间人数 ' + members.length + '，发言人数 ' + speakers.length}</Text>
      {active.current?.video && <>
        <VoipRoom mode='camera' devicePosition={back ? 'back' : 'front'} objectFit='cover'
          onError={() => show('本机画面不可用')} />
        {videos.map(id => <VoipRoom key={id} mode='video' openId={id} objectFit='contain'
          onError={() => show('成员画面不可用')} />)}
        <Button onClick={() => setBack(!back)}>切换通话摄像头</Button>
      </>}
      <Button disabled={busy} onClick={toggle}>{muted ? '恢复通话麦克风' : '通话静音'}</Button>
    </>}
    {active.current && <Button onClick={leave}>退出通话</Button>}
  </View>
}
