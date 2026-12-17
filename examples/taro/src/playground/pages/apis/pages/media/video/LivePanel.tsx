import { Unavailable } from '../../../../demos/Unavailable.htyf'
import { useState } from 'react'
import Taro from '@tarojs/taro'
import { Button, Image, Input, LivePlayer, Text, View } from '@tarojs/components'

const id = 'demo-live'
const messages: Record<number, string> = {
  2004: '正在播放', 2006: '直播已结束', 2007: '正在缓冲', [-2301]: '无法播放，请检查直播地址或网络'
}

export default function LivePanel ({ pauseVideo }: {pauseVideo?: () => void}) {
  const [src, setSrc] = useState('')
  const [notice, setNotice] = useState('输入你有权播放的直播地址')
  const [size, setSize] = useState('')
  const [image, setImage] = useState('')
  const [muted, setMuted] = useState(false)
  const [picture, setPicture] = useState(false)
  const context = () => Taro.createLivePlayerContext(id)
  const fail = ({ errMsg }: { errMsg: string }) => setNotice(errMsg)
  if (!Taro.canIUse('live-player')) return <Unavailable title='直播播放' reason='当前宿主没有提供直播播放器。' labels={['播放直播', '暂停直播', '恢复直播', '停止直播', '直播静音', '全屏播放', '小窗播放', '截取直播画面']} />
  return <View className='page-section'>
    <View>直播播放</View>
    <Input value={src} placeholder='RTMP 或 HTTPS 直播地址' onInput={event => {
      setSrc(event.detail.value.trim())
      setNotice('点击播放后开始连接')
      setImage('')
      setSize('')
      setPicture(false)
    }} />
    <LivePlayer id={id} src={src} muted={muted} mode='live' pictureInPictureMode='push'
      style={{ width: '100%', height: 200 }}
      onStateChange={({ detail }) => { if (messages[detail.code]) setNotice(messages[detail.code]) }}
      onNetStatus={({ detail: { info } }) => setSize(info.videoWidth + ' × ' + info.videoHeight)}
      onEnterPictureInPicture={() => setPicture(true)}
      onLeavePictureInPicture={() => setPicture(false)} />
    <View><Text>{notice}</Text></View>
    <View><Text>{size}</Text></View>
    <Button disabled={!src} onClick={() => {
      pauseVideo?.()
      setNotice('正在连接')
      context().play({ fail })
    }}>播放直播</Button>
    <Button onClick={() => context().pause({ success: () => setNotice('已暂停'), fail })}>暂停直播</Button>
    <Button onClick={() => context().resume({ fail })}>恢复直播</Button>
    <Button onClick={() => context().stop({ success: () => setNotice('已停止'), fail })}>停止直播</Button>
    <Button onClick={() => setMuted(!muted)}>{muted ? '恢复声音' : '直播静音'}</Button>
    <Button onClick={() => context().requestFullScreen({ direction: 0, fail })}>全屏播放</Button>
    <Button onClick={() => picture
      ? context().exitPictureInPicture({ fail })
      : context().requestPictureInPicture({ fail })}>{picture ? '退出小窗' : '小窗播放'}</Button>
    <Button onClick={() => setNotice(Taro.checkIsPictureInPictureActive() ? '小窗已开启' : '小窗未开启')}>查询小窗</Button>
    <Button onClick={() => context().snapshot({
      sourceType: 'stream', quality: 'compressed', fail,
      success: result => {
        setImage(result.tempImagePath)
        setNotice('已截取 ' + result.width + ' × ' + result.height)
      }
    })}>截取直播画面</Button>
    {image && <Image mode='widthFix' src={image} style={{ width: '100%' }} />}
  </View>
}
