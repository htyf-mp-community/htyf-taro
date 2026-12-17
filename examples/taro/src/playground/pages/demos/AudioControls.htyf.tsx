import { useEffect, useRef, useState } from 'react'
import Taro from '@tarojs/taro'
import { Input, Text, View } from '@tarojs/components'
import { Action, Control, Hint, https } from './shared'
import './index.scss'

type Player = Taro.InnerAudioContext
const names = ['Canplay', 'Play', 'Pause', 'Stop', 'Ended', 'TimeUpdate', 'Error', 'Waiting', 'Seeking', 'Seeked'] as const

// Retain the same callback for on/off. A partial host may expose one side only.
function audioSession(audio: Player, report: (message: string) => void, clock: (value: string) => void) {
  const played = () => report('正在播放 · onPlay')
  const paused = () => report('已暂停 · onPause')
  const stopped = () => { report('已停止 · onStop'); tick() }
  const ended = () => report('播放结束 · onEnded')
  const waiting = () => report('正在缓冲 · onWaiting')
  const ready = () => { report('可以播放 · onCanplay'); tick() }
  const seeking = () => report('正在跳转 · onSeeking')
  const seeked = () => { report('跳转完成 · onSeeked'); tick() }
  const failed: Taro.InnerAudioContext.OnErrorCallback = e => report('播放失败 · ' + e.errMsg)
  function tick() {
    clock((audio.currentTime || 0).toFixed(1) + ' / ' + (audio.duration || 0).toFixed(1) + ' 秒')
  }
  const missing = names.filter(n => typeof audio['on' + n as keyof Player] !== 'function' ||
    typeof audio['off' + n as keyof Player] !== 'function')
  let attached = false
  function listen(on: boolean) {
    if (attached === on) return
    attached = on
    if (!missing.includes('Canplay')) on ? audio.onCanplay(ready) : audio.offCanplay(ready)
    if (!missing.includes('Play')) on ? audio.onPlay(played) : audio.offPlay(played)
    if (!missing.includes('Pause')) on ? audio.onPause(paused) : audio.offPause(paused)
    if (!missing.includes('Stop')) on ? audio.onStop(stopped) : audio.offStop(stopped)
    if (!missing.includes('Ended')) on ? audio.onEnded(ended) : audio.offEnded(ended)
    if (!missing.includes('TimeUpdate')) on ? audio.onTimeUpdate(tick) : audio.offTimeUpdate(tick)
    if (!missing.includes('Error')) on ? audio.onError(failed) : audio.offError(failed)
    if (!missing.includes('Waiting')) on ? audio.onWaiting(waiting) : audio.offWaiting(waiting)
    if (!missing.includes('Seeking')) on ? audio.onSeeking(seeking) : audio.offSeeking(seeking)
    if (!missing.includes('Seeked')) on ? audio.onSeeked(seeked) : audio.offSeeked(seeked)
  }
  return { audio, listen, missing, release() { try { listen(false) } finally { audio.destroy() } } }
}

export function InnerPlayer({ url }: { url: string }) {
  const [event, report] = useState('等待创建播放器')
  const [position, clock] = useState('0.0 秒')
  const [seconds, setSeconds] = useState('1')
  const [listening, setListening] = useState(true)
  const current = useRef<ReturnType<typeof audioSession> | null>(null)
  const sample = useRef('')
  const supported = Taro.canIUse('createInnerAudioContext')
  const session = current.current
  const player = session?.audio
  function release() {
    const old = current.current
    current.current = null
    old?.release()
  }
  useEffect(() => () => {
    release()
    if (sample.current) {
      try { Taro.getFileSystemManager().unlinkSync(sample.current) } catch { /* expired */ }
      sample.current = ''
    }
  }, [])

  function play() {
    if (!url.trim() && !sample.current) {
      const fs = Taro.getFileSystemManager()
      const input = 'wxfile://tmp/inner-audio-' + Date.now() + '.mp4'
      fs.writeFileSync(input, require('./platform/clip.generated.js'), 'base64')
      try { sample.current = fs.saveFileSync(input) }
      catch (error) { fs.unlinkSync(input); throw error }
    }
    const src = url.trim() ? https(url.trim()) : sample.current
    release()
    const audio = Taro.createInnerAudioContext()
    const next = audioSession(audio, msg => { if (current.current === next) report(msg) }, clock)
    current.current = next
    clock('0.0 秒')
    report('正在加载音频')
    setListening(true)
    try {
      next.listen(true)
      audio.src = src
      audio.play()
    } catch (error) {
      release()
      report('创建播放器失败')
      throw error
    }
    return url.trim() ? '使用输入的音频地址' : '使用内置样片的两秒音轨'
  }
  const time = Number(seconds)
  const valid = !!seconds.trim() && Number.isFinite(time) && time >= 0 && (!player?.duration || time <= player.duration)
  return <View className='demo-card'>
    <Text className='demo-link'>内部音频 · InnerAudioContext</Text>
    <Hint>地址留空时播放内置两秒音轨。可在播放结束后重播或跳转。</Hint>
    <Action label='创建并播放内部音频' disabled={!supported} reason='当前宿主未提供内部音频。' run={play} />
    <Text className='demo-output'>{listening ? event : '监听已暂停，进度保留上次记录'} · {position}</Text>
    <View className='demo-controls'>
      <Control label='播放 / 继续' disabled={!player?.play} run={() => player?.play()} />
      <Control label='暂停' disabled={!player?.pause} run={() => player?.pause()} />
      <Control label='停止' disabled={!player?.stop} run={() => player?.stop()} />
    </View>
    <Hint>跳转位置（秒）</Hint>
    <Input className='demo-input' type='digit' value={seconds} onInput={e => setSeconds(e.detail.value)} />
    <View className='demo-controls'>
      <Control label='跳到指定位置' disabled={!player?.seek || !valid} run={() => player?.seek(time)} />
      <Control label={listening ? '取消全部监听' : '恢复全部监听'} disabled={!session || session.missing.length === names.length}
        run={() => { session?.listen(!listening); setListening(!listening); report('等待下一次播放事件') }} />
      <Control label='释放播放器' disabled={!player} run={() => { release(); setListening(true); report('已释放'); clock('0.0 秒') }} />
    </View>
    {!player && <Hint>创建播放器后可操作播放、进度和事件监听。</Hint>}
    {!valid && <Hint>请填写音频时长内的非负秒数。</Hint>}
    {player && (!player.seek || !player.pause || !player.stop) && <Hint>当前宿主未提供部分播放控制，相关按钮已禁用。</Hint>}
    <Hint>默认监听就绪、缓冲、播放、暂停、停止、结束、进度、错误和跳转开始与结束。</Hint>
    {!!session?.missing.length && <Hint>宿主缺少成对的监听方法，已跳过 {session.missing.join('、')}</Hint>}
  </View>
}
