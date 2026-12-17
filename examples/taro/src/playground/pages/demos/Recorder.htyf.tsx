import { useEffect, useRef, useState } from 'react'
import Taro from '@tarojs/taro'
import { Text, View } from '@tarojs/components'
import { Action, Control, Hint } from './shared'
import './index.scss'

type Phase = 'idle' | 'starting' | 'recording' | 'paused' | 'stopping'
type Receiver = {
  phase: (next: Phase, message: string) => void
  frame: Taro.RecorderManager.OnFrameRecordedCallback
  finish: Taro.RecorderManager.OnStopCallback
  interruption: (message: string) => void
}
type Slot = { owner?: Receiver }
// RecorderManager is shared within the mini program and has no off* methods.
// Bind once per manager, route to the owner, and drop all page refs on exit.
const slots = new WeakMap<Taro.RecorderManager, Slot>()
function bind(manager: Taro.RecorderManager) {
  const existing = slots.get(manager)
  if (existing) return existing
  const slot: Slot = {}
  manager.onStart(() => slot.owner?.phase('recording', '录音中 · onStart'))
  manager.onPause?.(() => slot.owner?.phase('paused', '已暂停 · onPause'))
  manager.onResume?.(() => slot.owner?.phase('recording', '已恢复 · onResume'))
  manager.onStop(result => { const owner = slot.owner; slot.owner = undefined; owner?.finish(result) })
  manager.onError(error => { const owner = slot.owner; slot.owner = undefined; owner?.phase('idle', error.errMsg) })
  manager.onFrameRecorded?.(frame => slot.owner?.frame(frame))
  manager.onInterruptionBegin?.(() => slot.owner?.interruption('系统打断了录音 · onInterruptionBegin'))
  manager.onInterruptionEnd?.(() => slot.owner?.interruption('系统打断结束 · onInterruptionEnd'))
  slots.set(manager, slot)
  return slot
}

export function Recorder({ otherBusy, onBusy, onFile }: {
  otherBusy: boolean, onBusy: (busy: boolean) => void, onFile: (path: string) => void
}) {
  const [state, change] = useState<Phase>('idle')
  const [status, report] = useState('等待开始')
  const [stream, setStream] = useState(false)
  const [info, show] = useState('')
  const [interrupt, notice] = useState('')
  const recording = useRef<{ manager: Taro.RecorderManager, slot: Slot, owner: Receiver } | null>(null)
  const idle = state === 'idle'
  const available = Taro.canIUse('getRecorderManager') && Taro.canIUse('RecorderManager.start') &&
    Taro.canIUse('RecorderManager.stop') && Taro.canIUse('RecorderManager.onStart') &&
    Taro.canIUse('RecorderManager.onStop') && Taro.canIUse('RecorderManager.onError')
  const frames = available && Taro.canIUse('RecorderManager.start.object.frameSize') && Taro.canIUse('RecorderManager.onFrameRecorded')
  const pausable = available && Taro.canIUse('RecorderManager.pause') && Taro.canIUse('RecorderManager.resume') &&
    Taro.canIUse('RecorderManager.onPause') && Taro.canIUse('RecorderManager.onResume')
  const events = available && Taro.canIUse('RecorderManager.onInterruptionBegin') && Taro.canIUse('RecorderManager.onInterruptionEnd')
  useEffect(() => () => {
    const active = recording.current
    if (active && active.slot.owner === active.owner) {
      active.slot.owner = undefined
      active.manager.stop()
    }
    recording.current = null
  }, [])

  function start() {
    if (recording.current || otherBusy) return
    const manager = Taro.getRecorderManager()
    const slot = bind(manager)
    if (slot.owner) throw Error('另一个页面正在录音')
    let count = 0, bytes = 0
    const owner: Receiver = {
      phase(next, message) {
        change(next)
        report(message)
        if (next === 'idle') { recording.current = null; onBusy(false) }
      },
      frame(frame) {
        bytes += frame.frameBuffer.byteLength
        show(++count + ' 帧 · ' + bytes + ' 字节' + (frame.isLastFrame ? ' · 最后一帧' : ''))
      },
      finish(result) {
        onFile(result.tempFilePath)
        owner.phase('idle', '录音完成 · ' + result.duration + ' ms · ' + result.fileSize + ' 字节')
      },
      interruption: notice
    }
    show('')
    notice('')
    slot.owner = owner
    recording.current = { manager, slot, owner }
    onBusy(true)
    owner.phase('starting', '等待麦克风授权与启动')
    try {
      manager.start(stream && frames
        ? { duration: 60000, format: 'mp3', frameSize: 8, sampleRate: 44100, numberOfChannels: 1, encodeBitRate: 128000 }
        : { duration: 60000, format: 'aac' })
    } catch (error) {
      slot.owner = undefined
      owner.phase('idle', String(error))
    }
  }
  return <View className='demo-card'>
    <Text className='demo-link'>录音管理器 · RecorderManager</Text>
    <Hint>需麦克风权限，最长 60 秒。分帧模式只显示帧数和字节数，不上传音频。</Hint>
    <View className='demo-controls'>
      <Control label='普通录音 · AAC' disabled={!available || !idle} active={!stream} run={() => setStream(false)} />
      <Control label='分帧录音 · MP3' disabled={!frames || !idle} active={stream} run={() => setStream(true)} />
    </View>
    {!frames && <Hint>当前宿主未提供录音分帧或帧事件。</Hint>}
    <Action label='开始管理器录音' disabled={!available || otherBusy || !idle}
      reason={!available ? '宿主未提供录音管理器或必要的录音控制和事件。' : otherBusy ? '请先停止普通录音或语音播放。' : '当前录音结束后可再次开始。'} run={start} />
    <View className='demo-controls'>
      <Control label='暂停录音' disabled={!pausable || state !== 'recording'} run={() => recording.current?.manager.pause()} />
      <Control label='继续录音' disabled={!pausable || state !== 'paused'} run={() => recording.current?.manager.resume()} />
      <Control label='停止并保存' disabled={idle || state === 'stopping'} run={() => {
        change('stopping')
        recording.current?.manager.stop()
      }} />
    </View>
    <Text className='demo-output'>{status}</Text>
    {!!info && <Text className='demo-list'>{info}</Text>}
    <Hint>{!pausable ? '当前宿主不支持暂停与恢复。' : '录音中可暂停，暂停后可继续。停止后在下方回放。'}</Hint>
    <Hint>{!events ? '宿主不提供系统打断事件。' : interrupt || '开始后监听系统打断、恢复和录音错误。'}</Hint>
  </View>
}
