import { DisabledMethods } from '../../../../demos/Unavailable.htyf'
import FocusedDemo from '../../../../demos/FocusedDemo'
import { useEffect, useRef, useState } from 'react';
import Taro, { useRouter } from '@tarojs/taro';
import { View, Video, Button, Text } from '@tarojs/components';
import { hadlePermissionsDeny } from '../../../../utils/index'

import LivePanel from './LivePanel'
import PushPanel from './PushPanel'
import DirectPanel from './DirectPanel'
import VoipPanel from './VoipPanel'
import "./index.scss";

// Use the same two-second fixture as the media SDK examples. Only local
// files can be handed to openVideoEditor or compressVideo.
function prepareSample() {
  const fs = Taro.getFileSystemManager()
  const input = 'wxfile://tmp/video-example-' + Date.now() + '.mp4'
  fs.writeFileSync(input, require('../../../../demos/platform/clip.generated.js'), 'base64')
  try {
    return fs.saveFileSync(input)
  } catch (error) {
    fs.unlinkSync(input)
    throw error
  }
}

/**
 * 媒体-视频
 * @returns 
 */
const Index = () => {
  const { focus } = useRouter().params
  const [video, setVideo] = useState<Taro.VideoContext | null>(null)
  const [notice, setNotice] = useState('视频加载中…')
  const [attempt, retry] = useState(0)
  const [failed, setFailed] = useState(false)

  const [filePath, changeSource] = useState('')
  function setFilePage(src: string) {
    setVideo(null)
    setFailed(false)
    setNotice('视频加载中…')
    changeSource(src)
    retry(n => n + 1)
  }

  const [original, setOriginal] = useState('')
  const [compressing, setCompressing] = useState(false)
  const [sharing, setSharing] = useState(false)
  const [cover, setCover] = useState('')
  const [status, setStatus] = useState('')
  const [sample, setSample] = useState('')
  const choosing = useRef(false)
  const [picking, setPicking] = useState(false)
  const editable = Taro.canIUse('openVideoEditor')
  const compressible = Taro.canIUse('compressVideo')
  const busy = picking || compressing || sharing

  function useSource(src: string) {
    video?.pause()
    setStatus('')
    setCover('')
    setOriginal(src)
    setFilePage(src)
  }

  useEffect(() => {
    if (focus && focus !== 'video') return
    void Taro.setNavigationBarTitle({ title: '视频编辑与压缩' })
    let src = ''
    try {
      src = prepareSample()
      setSample(src)
      useSource(src)
    } catch {
      setNotice('内置样片无法载入，请选择本地视频')
    }
    return () => {
      if (src) {
        try { Taro.getFileSystemManager().unlinkSync(src) } catch { /* Already removed. */ }
      }
    }
  }, [focus])

  const edit = async () => {
    if (compressing || sharing || !original) return
    video?.pause()
    setCompressing(true)
    setStatus('正在打开编辑器…')
    try {
      const clip = await Taro.openVideoEditor({ filePath: original })
      setCover(clip.tempThumbPath)
      setFilePage(clip.tempFilePath)
      setStatus(`已剪辑，${(clip.duration / 1000).toFixed(2)} 秒，${clip.size} 字节`)
    } catch (error) {
      const message = (error as { errMsg: string }).errMsg
      setStatus(message === 'openVideoEditor:fail cancel' ? '已取消剪辑' : message)
    } finally {
      setCompressing(false)
    }
  }
  const compress = async (custom: boolean) => {
    if (compressing || sharing || !original) return
    setCompressing(true)
    video?.pause()
    setStatus('正在压缩视频')
    try {
      const result = custom
        ? await Taro.compressVideo({ src: original, resolution: 0.5, fps: 15, bitrate: 400 })
        : await Taro.compressVideo({ src: original, quality: 'medium' })
      setCover('')
      setFilePage(result.tempFilePath)
      setStatus('已压缩，' + Number(result.size).toFixed(1) + ' kB')
    } catch (error) {
      setStatus((error as { errMsg: string }).errMsg)
    } finally { setCompressing(false) }
  }
  const sendVideo = async (favorite: boolean) => {
    if (sharing || !filePath) return
    setSharing(true)
    try {
      if (favorite) await Taro.addVideoToFavorites({ videoPath: filePath })
      else await Taro.shareVideoMessage({ videoPath: filePath })
      setStatus('已完成所选操作')
    } catch (error) {
      setStatus((error as { errMsg: string }).errMsg)
    } finally {
      setSharing(false)
    }
  }

  function loadFailed() {
    setVideo(null)
    setFailed(true)
    setNotice('视频加载失败，请重试或选择本地视频')
  }

  function loaded() {
    try {
      setVideo(Taro.createVideoContext('video'))
      setFailed(false)
      setNotice('视频已就绪')
    } catch { loadFailed() }
  }

  async function choose(compressed: boolean) {
    if (choosing.current || busy) return
    choosing.current = true
    setPicking(true)
    video?.pause()
    try {
      const res = await Taro.chooseVideo({ sourceType: ['album', 'camera'], maxDuration: 60, camera: 'back', compressed })
      useSource(res.tempFilePath)
    } catch (error) {
      const message = (error as { errMsg?: string })?.errMsg
      if (message === 'Permissions denied!') hadlePermissionsDeny({ perssionText: '相机或照片' })
      setStatus(message?.includes('cancel') ? '已取消选择' : message || '未能读取视频')
    } finally {
      choosing.current = false
      setPicking(false)
    }
  }

  const controls: Record<string, (ctx: Taro.VideoContext) => unknown> = {
    '播放 · play': ctx => ctx.play(),
    '暂停 · pause': ctx => ctx.pause(),
    '停止 · stop': ctx => ctx.stop(),
    '跳至第 1 秒 · seek': ctx => ctx.seek(1),
    '1.5 倍速 · playbackRate': ctx => ctx.playbackRate(1.5),
    '恢复原速 · playbackRate': ctx => ctx.playbackRate(1),
    '全屏 · requestFullScreen': ctx => ctx.requestFullScreen({}),
    '竖屏 · 0°': ctx => ctx.requestFullScreen({ direction: 0 }),
    '逆时针横屏 · 90°': ctx => ctx.requestFullScreen({ direction: 90 }),
    '顺时针横屏 · -90°': ctx => ctx.requestFullScreen({ direction: -90 }),
    '退出全屏 · exitFullScreen': ctx => ctx.exitFullScreen(),
    '发送弹幕 · sendDanmu': ctx => ctx.sendDanmu({ text: '红糖云服', color: '#ffffff' }),
    '隐藏状态栏 · hideStatusBar': ctx => ctx.hideStatusBar(),
    '显示状态栏 · showStatusBar': ctx => ctx.showStatusBar(),
    '允许后台播放 · requestBackgroundPlayback': ctx => ctx.requestBackgroundPlayback(),
    '关闭后台播放 · exitBackgroundPlayback': ctx => ctx.exitBackgroundPlayback(),
    '退出小窗 · exitPictureInPicture': ctx => ctx.exitPictureInPicture({})
  }
  async function control(label: string) {
    if (!video) return
    try {
      await controls[label](video)
      setNotice('已调用 ' + label)
    } catch (error) {
      setNotice((error as { errMsg?: string }).errMsg || String(error))
    }
  }

  if (focus === 'live' || focus === 'voip' || focus === 'streams') {
    return <FocusedDemo focus={focus}>
      {focus !== 'voip' && <><LivePanel /><PushPanel />
        <DisabledMethods factory='createLivePlayerContext' />
        <DisabledMethods factory='createLivePusherContext' />
      </>}
      {focus !== 'live' && <><DirectPanel /><VoipPanel /></>}
    </FocusedDemo>
  }
  return (
    <View className='demo-video-page'>
      {!!filePath && <Video
        key={attempt}
        id="video"
        className='preview'
        onLoadedMetaData={loaded}
        onError={loadFailed}
        src={filePath}
        poster={cover}
        controls
        pictureInPictureMode="push"
        autoplay={filePath !== original}
        initialTime={0}
        loop={false}
        muted
      />}
      <View className='video-info'>
        <Text className='video-source'>{!filePath ? '未选择视频' : filePath !== original ? '处理结果' : original === sample ? '内置样片 · 2 秒' : '本地视频'}</Text>
        <Text className='video-message'>{notice}</Text>
      </View>
      {failed && <Button onClick={() => setFilePage(filePath)}>重试加载</Button>}
      <View className='video-tools'>
        <Text className='video-title'>视频编辑</Text>
        <Text className='video-guide'>直接剪辑样片，或选择自己的视频。剪辑和压缩均从原片开始。</Text>
        <Button className='video-primary' type='primary' disabled={!editable || !original || busy} onClick={edit}>剪辑本地视频</Button>
        {!editable && <Text className='video-guide'>当前宿主没有提供 openVideoEditor，请使用带视频编辑模块的客户端。</Text>}
        <Button className='video-control' disabled={busy} onClick={() => choose(false)}>选择原视频 · chooseVideo</Button>
        <Button className='video-control' disabled={busy} onClick={() => choose(true)}>选择并压缩 · chooseVideo</Button>
        {!!sample && sample !== original && <Button className='video-control' disabled={busy} onClick={() => useSource(sample)}>使用内置样片</Button>}
        {!!status && <Text className='video-note'>{status}</Text>}
        <Button className='video-control' disabled={filePath === original || !original || busy}
          onClick={() => { setCover(''); setFilePage(original); setStatus('已切回原视频') }}>查看原视频</Button>
      </View>
      <View className='video-tools'>
        <Text className='video-title'>压缩与分享</Text>
        {!compressible && <Text className='video-guide'>当前宿主不支持 compressVideo。</Text>}
        <Button className='video-control' disabled={!compressible || !original || busy} onClick={() => compress(false)}>压缩视频（中等质量）</Button>
        <Button className='video-control' disabled={!compressible || !original || busy} onClick={() => compress(true)}>压缩视频（半分辨率）</Button>
        <Button className='video-control' disabled={busy || !filePath || !Taro.canIUse('shareVideoMessage')}
          onClick={() => sendVideo(false)}>分享视频 · shareVideoMessage</Button>
        <Button className='video-control' disabled={busy || !filePath || !Taro.canIUse('addVideoToFavorites')}
          onClick={() => sendVideo(true)}>收藏视频 · addVideoToFavorites</Button>
      </View>
      <View className='video-tools'>
        <Text className='video-title'>播放控制</Text>
        {Object.keys(controls).map(label => <Button key={label}
          className='video-play-control' disabled={!video || busy}
          style={{opacity: video && !busy ? 1 : 0.48}}
          hoverStyle={{backgroundColor: '#e0e9ff'}} onClick={() => control(label)}>{label}</Button>)}
        {!focus && <>
          <LivePanel pauseVideo={() => video?.pause()} />
          <PushPanel pauseVideo={() => video?.pause()} />
          <DisabledMethods factory='createLivePlayerContext' />
          <DisabledMethods factory='createLivePusherContext' />
          <DirectPanel />
          <VoipPanel />
        </>}
      </View>
    </View>
  )
}

export default Index;
