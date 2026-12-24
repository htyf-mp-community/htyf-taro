import { useEffect, useRef, useState } from 'react'
import Taro from '@tarojs/taro'
import { Audio, Image, Text, View } from '@tarojs/components'
import { Action, Actions, confirmAction, Control, Field, Hint, https, Listen } from './shared'
import { InnerPlayer } from './AudioControls.htyf'
import { Recorder } from './Recorder.htyf'
import './index.scss'

export function Media() {
  const [files, setFiles] = useState<Taro.chooseMedia.ChooseMedia[]>([])
  const [current, select] = useState(0)
  const file = files[current]
  const src = file?.tempFilePath
  const video = file?.fileType === 'video'
  const preview = video ? file.thumbTempFilePath : src
  function update(tempFilePath: string) {
    setFiles(items => items.map(item => item === file ? { ...item, tempFilePath } : item))
  }
  return <>
    <Action label='从相册选择图片或视频（最多 20 项）' run={async () => {
      const result = await Taro.chooseMedia({ sourceType: ['album'], mediaType: ['image', 'video'], count: 20 })
      if (!result.tempFiles.length) return '未选择'
      select(0)
      setFiles(result.tempFiles.map(item => ({ ...item, fileType: item.fileType || result.type })))
      return { type: result.type, count: result.tempFiles.length }
    }} />
    {!!src && <>
      <Hint>{current + 1} / {files.length} · {video ? '视频' : '图片'}</Hint>
      {!!preview && <Image src={preview} mode='aspectFit' style={{ width: '100%', height: 180 }} />}
      {files.length > 1 && <View className='demo-controls'>
        <Control label='上一项' disabled={current === 0} run={() => select(current - 1)} />
        <Control label='下一项' disabled={current === files.length - 1} run={() => select(current + 1)} />
      </View>}
      <Action label='previewMedia' run={() => Taro.previewMedia({
        current, sources: files.map(item => ({ url: item.tempFilePath, type: item.fileType === 'video' ? 'video' : 'image' }))
      })} />
      {video ? <Actions items={{
        getVideoInfo: () => Taro.getVideoInfo({ src }),
        '保存到相册': async () => await confirmAction('在相册中保存该视频的副本？')
          ? Taro.saveVideoToPhotosAlbum({ filePath: src }) : '已取消'
      }} /> : <Actions items={{
        '裁剪为正方形': async () => update((await Taro.cropImage({ src, cropScale: '1:1' })).tempFilePath),
        '编辑图片': async () => update((await Taro.editImage({ src })).tempFilePath)
      }} />}
    </>}
  </>
}

export function AudioDemo() {
  const [url, change] = useState('')
  const [src, setSrc] = useState('')
  const [event, setEvent] = useState('')
  return <>
    <Field label='音频 HTTPS 地址' value={url} change={change} />
    <InnerPlayer url={url} />
    <Action label='加载 Audio 组件' run={() => setSrc(https(url))} />
    {!!src && <>
      <Audio id='music' key={src} controls src={src} name='示例音频' onPlay={() => setEvent('播放中')}
        onPause={() => setEvent('已暂停')} onError={() => setEvent('音频加载失败')} />
      <Actions items={{
        '播放组件音频': () => Taro.createAudioContext('music').play(),
        '暂停组件音频': () => Taro.createAudioContext('music').pause()
      }} />
    </>}
    <Hint>{event}</Hint>
    <Actions items={{
      '遵循系统静音设置': () => Taro.setInnerAudioOption({ obeyMuteSwitch: true }),
      '检查 Web Audio 采样率': async () => {
        const context = Taro.createWebAudioContext()
        try { return { sampleRate: context.sampleRate, state: context.state } }
        finally { await context.close() }
      }
    }} />
    <Listen name='AudioInterruptionBegin' on={Taro.onAudioInterruptionBegin} off={Taro.offAudioInterruptionBegin} />
    <Listen name='AudioInterruptionEnd' on={Taro.onAudioInterruptionEnd} off={Taro.offAudioInterruptionEnd} />
  </>
}

export function RecordDemo() {
  const [filePath, save] = useState('')
  const [managerBusy, setManagerBusy] = useState(false)
  const [replaying, setReplaying] = useState(false)
  const [voiceLoaded, setVoiceLoaded] = useState(false)
  const [recording, show] = useState(false)
  const active = useRef(false)
  const playing = useRef(false)
  useEffect(() => () => {
    if (active.current) Taro.getRecorderManager().stop()
    if (playing.current) Taro.stopVoice({})
  }, [])
  return <>
    <Recorder otherBusy={recording || replaying} onBusy={setManagerBusy} onFile={save} />
    <Hint>语音回放 · 两种录音共用最后一次生成的临时文件。</Hint>
    <Action label='播放录音' disabled={!filePath || managerBusy || recording}
      reason={!filePath ? '请先完成录音。' : '请先停止录音。'} run={async () => {
        playing.current = true
        setVoiceLoaded(true)
        setReplaying(true)
        try { return await Taro.playVoice({ filePath }) }
        catch (error) { playing.current = false; setVoiceLoaded(false); setReplaying(false); throw error }
      }} />
    {replaying && <Hint>可再次播放。兼容接口不通知自然结束，点「停止回放」可释放播放器并重新录音。</Hint>}
    <Action label='暂停回放' disabled={!replaying} reason='播放录音后可操作。' run={async () => { await Taro.pauseVoice({}); setReplaying(false) }} />
    <Action label='停止回放' disabled={!voiceLoaded} reason='播放录音后可操作。' run={async () => { await Taro.stopVoice({}); playing.current = false; setVoiceLoaded(false); setReplaying(false) }} />
    <Hint>兼容接口 · 授权麦克风后录音，停止时返回临时文件。最长 60 秒。</Hint>
    <Action label='getAvailableAudioSources' run={() => Taro.getAvailableAudioSources({})} />
    <Action label='开始录音' disabled={recording || managerBusy || replaying} reason='请先结束当前录音或回放。' run={async () => {
      active.current = true
      show(true)
      try {
        save((await Taro.startRecord({})).tempFilePath)
        return '已生成录音'
      } finally { show(false); active.current = false }
    }} />
    <Action label='结束录音' disabled={!recording} reason='请先启动上方的兼容接口录音。' run={() => Taro.stopRecord({})} />
  </>
}

let notify: ((event: string) => void) | undefined
let listening = false
function bindAudio() {
  if (listening) return
  Taro.onBackgroundAudioPause(() => notify?.('已暂停'))
  Taro.onBackgroundAudioPlay(() => notify?.('播放中'))
  Taro.onBackgroundAudioStop(() => notify?.('已停止'))
  listening = true
}

export function Background() {
  const [url, change] = useState('')
  const [event, setEvent] = useState('未播放')
  const started = useRef(false)
  useEffect(() => {
    notify = setEvent
    return () => {
      notify = undefined
      if (started.current) Taro.getBackgroundAudioManager().stop()
    }
  }, [])
  return <>
    <Field label='背景音乐 HTTPS 地址' value={url} change={change} />
    <Text className='demo-output'>{event}</Text>
    <Actions items={{
      '监听并播放背景音乐': () => {
        const dataUrl = https(url)
        bindAudio()
        started.current = true
        return Taro.playBackgroundAudio({ dataUrl, title: '示例音乐' })
      },
      '读取播放进度': () => {
        const manager = Taro.getBackgroundAudioManager()
        return { currentTime: manager.currentTime, duration: manager.duration }
      },
      getBackgroundAudioPlayerState: () => Taro.getBackgroundAudioPlayerState({}),
      pauseBackgroundAudio: () => Taro.pauseBackgroundAudio({}),
      '跳到第 5 秒': () => Taro.seekBackgroundAudio({ position: 5 }),
      stopBackgroundAudio: () => Taro.stopBackgroundAudio({})
    }} />
  </>
}
