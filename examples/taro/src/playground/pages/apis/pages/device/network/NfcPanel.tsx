import { useCallback, useEffect, useRef, useState } from 'react'
import Taro, { useDidHide } from '@tarojs/taro'
import { Button, Text, View } from '@tarojs/components'

const aid = 'F222222222'
type Mode = 'reader' | 'hce'
const errors: Record<number, string> = {
  13000: '当前设备不支持 NFC', 13001: '请先打开系统 NFC 开关', 13002: '当前设备不支持卡模拟',
  13006: '注册应用标识失败', 13013: '标签已更换，请重新贴近手机', 13019: '未获得授权',
  13021: '已有 NFC 会话', 13024: '当前标签不支持此操作'
}

export default function NfcPanel () {
  const supported = Taro.canIUse('getNFCAdapter')
  const emulation = Taro.canIUse('startHCE')
  const [mode, setMode] = useState<Mode | null>(null)
  const [busy, setBusy] = useState(false)
  const [writable, setWritable] = useState(false)
  const [status, setStatus] = useState('')
  const active = useRef<Mode | null>(null)
  const generation = useRef(0)
  const adapter = useRef<Taro.NFCAdapter | null>(null)
  const showError = (e: unknown) => {
    const code = (e as TaroGeneral.NFCError)?.errCode
    setStatus(errors[code] || 'NFC 操作失败 ' + (code || ''))
  }
  const found = useCallback(({ techs, messages }: Taro.NFCAdapter.onDiscovered.CallbackResult) => {
    if (active.current !== 'reader') return
    setStatus(techs.join('、') + '　共 ' + messages.length + ' 条 NDEF 记录')
    setWritable(!!adapter.current && techs.includes(adapter.current.tech.ndef))
  }, [])
  const command = useCallback(({ messageType }: Taro.onHCEMessage.CallbackResult) => {
    if (active.current !== 'hce') return
    if (messageType === 2) return setStatus('读卡器已离场')
    const stamp = generation.current
    void Taro.sendHCEMessage({ data: new Uint8Array([0x90, 0]).buffer }).then(() => {
      if (stamp === generation.current) setStatus('已回复测试指令')
    }, e => { if (stamp === generation.current) showError(e) })
  }, [])

  const release = useCallback(async () => {
    const previous = active.current
    active.current = null
    if (previous === 'reader' && adapter.current) {
      adapter.current.offDiscovered(found)
      await adapter.current.stopDiscovery()
    } else if (previous === 'hce') {
      Taro.offHCEMessage(command)
      await Taro.stopHCE()
    }
  }, [found, command])
  const hide = useCallback(() => {
    generation.current++
    void release().catch(() => {})
  }, [release])
  useEffect(() => hide, [hide])
  useDidHide(() => {
    hide()
    setMode(null)
    setBusy(false)
    setWritable(false)
    setStatus('')
  })

  async function toggle (next: Mode) {
    const stamp = ++generation.current
    setBusy(true)
    setWritable(false)
    try {
      if (active.current) {
        await release()
        if (stamp === generation.current) setStatus('已停止 NFC')
      } else if (next === 'reader') {
        const reader = Taro.getNFCAdapter()
        adapter.current = reader
        active.current = next
        reader.onDiscovered(found)
        await reader.startDiscovery()
        if (stamp === generation.current) setStatus('请将测试标签贴近手机')
      } else {
        await Taro.getHCEState()
        if (stamp !== generation.current) return
        active.current = next
        Taro.onHCEMessage(command)
        await Taro.startHCE({ aid_list: [aid] })
        if (stamp === generation.current) setStatus('等待测试读卡器，应用标识 ' + aid)
      }
    } catch (error) {
      if (stamp !== generation.current) return
      await release().catch(() => {})
      if (stamp === generation.current) showError(error)
    } finally {
      if (stamp === generation.current) {
        setMode(active.current)
        setBusy(false)
      }
    }
  }

  async function write () {
    if (!adapter.current || active.current !== 'reader') return
    const stamp = generation.current
    const ndef = adapter.current.getNdef()
    setBusy(true)
    try {
      await ndef.connect()
      try {
        await ndef.writeNdefMessage({ texts: ['HTYF NFC'] })
        if (stamp === generation.current) setStatus('已写入测试文本，请移开标签再贴近读取')
      } finally { await ndef.close().catch(() => {}) }
    } catch (error) {
      if (stamp === generation.current) showError(error)
    } finally {
      if (stamp === generation.current) setBusy(false)
    }
  }

  return <View className='api-page__body'>
    <Text>NFC 标签与卡模拟</Text>
    <Text>{supported ? '请使用自己的测试标签。写入会覆盖原有 NDEF 消息。' : errors[13000]}</Text>
    <Button disabled={!supported || busy || mode === 'hce'} onClick={() => toggle('reader')}>
      {mode === 'reader' ? '停止读卡' : '扫描 NFC 标签'}
    </Button>
    {mode === 'reader' && writable && <Button disabled={busy} onClick={write}>写入测试文本 HTYF NFC</Button>}
    {emulation && <Button disabled={busy || mode === 'reader'} onClick={() => toggle('hce')}>
      {mode === 'hce' ? '停止卡模拟' : '开启 NFC 卡模拟'}
    </Button>}
    {!!status && <Text>{status}</Text>}
  </View>
}
