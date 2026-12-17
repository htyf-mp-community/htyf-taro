import { useEffect, useRef, useState } from 'react'
import Taro from '@tarojs/taro'
import { Image, Video, View } from '@tarojs/components'
import { Action } from '../shared'
import { Unavailable } from '../Unavailable.htyf'
import { decode, detect, environment, inference, play, record, remux, save } from './samples.htyf'
import '../index.scss'

function remove(path: string) {
  if (path) {
    try { Taro.getFileSystemManager().unlinkSync(path) } catch { /* Already cleaned by the sandbox. */ }
  }
}

export function SdkExamples({ name }: { name: string }) {
  const live = useRef(true)
  const initialized = useRef(false)
  const [image, setImage] = useState('')
  const [video, setVideo] = useState('')
  const [busy, setBusy] = useState(false)
  const audio = useRef<Awaited<ReturnType<typeof play>> | null>(null)
  const videoFile = useRef('')
  useEffect(() => {
    live.current = true
    return () => {
      live.current = false
      remove(videoFile.current)
      void audio.current?.release().catch(() => {})
      if (initialized.current) void Taro.stopFaceDetect({}).catch(() => {})
    }
  }, [])
  if (!Taro.canIUse(name)) return <Unavailable title='SDK 能力' labels={[name]} reason='请使用包含此能力的新版 RN SDK 宿主。' />
  function action(label: string, run: () => unknown) {
    return <Action label={label} disabled={busy} run={async () => {
      setBusy(true)
      try { return await run() } finally { if (live.current) setBusy(false) }
    }} />
  }
  async function init() {
    const result = await Taro.initFaceDetect({})
    if (!live.current) return Taro.stopFaceDetect({})
    initialized.current = true
    return result
  }
  async function testImage(photo: boolean) {
    if (!initialized.current) await init()
    if (!live.current) return
    const result = await detect(photo)
    if (live.current) setImage(result.image)
    return result.info
  }
  async function showVideo() {
    const result = name === 'createMediaRecorder' ? await record(() => live.current) : await remux()
    if (!live.current) return remove(result.tempFilePath)
    remove(videoFile.current)
    videoFile.current = result.tempFilePath
    setVideo(result.tempFilePath)
    const { tempFilePath, ...details } = result
    return { fileName: tempFilePath.split('/').pop(), ...details }
  }
  return <>
    {!!image && <Image mode='aspectFit' src={image} style={{ width: '100%', height: 170 }} />}
    {!!video && <View style={{ height: 174 }}>
      <Video key={video} src={video} controls autoplay muted style={{ width: '100%', height: 170 }} />
    </View>}
    {name === 'preloadWebview' && action('预加载 SDK WebView', () => Taro.preloadWebview({}))}
    {name === 'saveFileToDisk' && action('另存示例文本', save)}
    {name === 'createInferenceSession' && action('运行加法模型', inference)}
    {name === 'getInferenceEnvInfo' && action('读取推理环境', environment)}
    {name === 'createVideoDecoder' && action('解码第 0.5 秒的画面', async () => {
      const result = await decode()
      if (live.current) setImage(result.image)
      return result.info
    })}
    {name === 'createMediaRecorder' && action('录制画布并回放', showVideo)}
    {name === 'createMediaContainer' && action('导出无声 MP4 并回放', showVideo)}
    {name === 'createMediaAudioPlayer' && <>
      {action('播放音轨', async () => {
        await audio.current?.release()
        const player = await play()
        if (!live.current) return player.release()
        audio.current = player
        return '已开始播放'
      })}
      {action('停止播放', async () => {
        if (!audio.current) throw Error('请先播放音轨')
        await audio.current.stop()
        await audio.current.release()
        audio.current = null
        return '播放已停止，音频和解码器已释放'
      })}
    </>}
    {['initFaceDetect', 'faceDetect', 'stopFaceDetect'].includes(name) && <>
      {action('初始化人脸检测', init)}
      {action('检测示例图', () => testImage(false))}
      {action('选择本地照片并检测', () => testImage(true))}
      {action('停止检测并清除图像', async () => {
        const result = await Taro.stopFaceDetect({})
        initialized.current = false
        setImage('')
        return result
      })}
    </>}
  </>
}
