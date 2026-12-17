import { Unavailable } from '../../../../demos/Unavailable.htyf'
import { useState } from 'react'
import Taro from '@tarojs/taro'
import { Button, Input, LivePusher, Text, View } from '@tarojs/components'

export default function PushPanel ({ pauseVideo }: {pauseVideo?: () => void}) {
  const [url, setUrl] = useState('')
  const [status, show] = useState('预览需要相机和麦克风权限。确认推流后才会发送音视频。')
  const [stats, setStats] = useState('')
  const [silent, mute] = useState(false)
  const [busy, setBusy] = useState(false)
  if (!Taro.canIUse('live-pusher')) return <Unavailable title='直播推流' reason='当前宿主没有提供推流模块，预览和推流需要摄像头与麦克风。' labels={['开启预览', '关闭预览', '开始推流', '暂停推流', '恢复推流', '切换摄像头', '切换闪光灯', '关闭麦克风', '停止推流']} />
  const context = () => Taro.createLivePusherContext()
  function run (method: 'start' | 'stop' | 'pause' | 'resume' | 'startPreview' | 'stopPreview' | 'switchCamera' | 'toggleTorch', message: string) {
    if (method !== 'stop') setBusy(true)
    if (method === 'stop' || method === 'pause') setStats('')
    if (method === 'start' || method === 'startPreview') pauseVideo?.()
    context()[method]({
      success: () => { if (message) show(message) },
      fail: result => show(result.errMsg),
      complete: () => setBusy(false)
    })
  }
  return <View className='page-section'>
    <View>直播推流</View>
    <Input password value={url} disabled={busy} placeholder='输入自己的 RTMP 推流地址，含推流密钥'
      onInput={e => { setUrl(e.detail.value.trim()); setStats(''); show('地址已更新，原推流已停止') }} />
    <LivePusher url={url} mode='HD' enableMic={!silent} style={{ width: '100%', height: 260 }}
      onStateChange={e => {
        if (e.detail.code === 1003) show('相机预览已开启')
        if (e.detail.code === 1002) show('推流已连接')
      }}
      onNetStatus={e => setStats(e.detail.info.videoFPS + ' fps · ' + e.detail.info.netSpeed + ' kbps')}
      onError={e => { show(e.detail.errMsg); setStats('') }} />
    <View><Text>{status}</Text></View>
    <View><Text>{stats}</Text></View>
    <Button disabled={busy} onClick={() => run('startPreview', '相机预览已开启')}>开启预览</Button>
    <Button disabled={busy} onClick={() => run('stopPreview', '已关闭预览，推流期间请点停止推流结束发送')}>关闭预览</Button>
    <Button disabled={busy || !url} onClick={() => { show('等待推流连接'); run('start', '') }}>开始推流</Button>
    <Button disabled={busy} onClick={() => run('pause', '推流已暂停，恢复时将重新连接')}>暂停推流</Button>
    <Button disabled={busy} onClick={() => run('resume', '')}>恢复推流</Button>
    <Button disabled={busy} onClick={() => run('switchCamera', '已切换摄像头')}>切换摄像头</Button>
    <Button disabled={busy} onClick={() => run('toggleTorch', '已切换闪光灯')}>切换闪光灯</Button>
    <Button onClick={() => mute(!silent)}>{silent ? '开启麦克风' : '关闭麦克风'}</Button>
    <Button onClick={() => run('stop', '推流和预览已停止')}>停止推流</Button>
  </View>
}
