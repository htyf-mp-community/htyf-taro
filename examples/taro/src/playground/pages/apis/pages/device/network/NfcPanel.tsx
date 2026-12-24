import { useCallback, useEffect, useRef, useState } from 'react'
import Taro, { useDidHide } from '@tarojs/taro'
import { Button, Text, View } from '@tarojs/components'
import NfcTools from './NfcTools.htyf'
import './index.scss'

const aid = 'F222222222'
type Mode = 'reader' | 'hce'
const errors: Record<number, string> = {
  13000: '当前设备不支持 NFC', 13001: '请先打开系统 NFC 开关', 13002: '当前设备不支持卡模拟',
  13006: '注册应用标识失败', 13011: '请检查写入内容和标签容量', 13013: '标签已离开或更换，请重新扫描原标签',
  13017: '扫描超时或通信中断，请重新贴近标签', 13018: '扫描已取消或结束', 13019: '未获得授权',
  13021: '已有 NFC 会话', 13024: '当前标签不支持此操作'
}

export default function NfcPanel () {
  const supported = Taro.canIUse('getNFCAdapter')
  const ndefOnly = supported && Taro.canIUse('NFCAdapter.getNdef') && !Taro.canIUse('NFCAdapter.getNfcA')
  const emulation = Taro.canIUse('startHCE')
  const [mode, setMode] = useState<Mode | null>(null)
  const [busy, setBusy] = useState(false)
  const [tag, setTag] = useState<Taro.NFCAdapter.onDiscovered.CallbackResult | null>(null)
  const [messageCount, setMessageCount] = useState(0)
  const [status, setStatus] = useState('')
  const active = useRef<Mode | null>(null)
  const generation = useRef(0)
  const adapter = useRef<Taro.NFCAdapter | null>(null)
  const showError = (e: unknown) => {
    const code = (e as TaroGeneral.NFCError)?.errCode
    setStatus(errors[code] || (e instanceof Error ? e.message : 'NFC 操作失败 ' + (code || '')))
  }
  const ndefReceived = useCallback(() => {
    if (active.current === 'reader') setMessageCount(count => count + 1)
  }, [])
  const found = useCallback((value: Taro.NFCAdapter.onDiscovered.CallbackResult) => {
    const { techs, messages } = value
    if (active.current !== 'reader') return
    setStatus(techs.join('、') + '　共 ' + messages.length + ' 条 NDEF 记录')
    setTag(value)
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
      const reader = adapter.current
      adapter.current = null
      reader.offDiscovered(found)
      reader.getNdef().offNdefMessage(ndefReceived)
      await reader.stopDiscovery()
    } else if (previous === 'hce') {
      Taro.offHCEMessage(command)
      await Taro.stopHCE()
    }
  }, [found, command, ndefReceived])
  const hide = useCallback(() => {
    generation.current++
    void release().catch(() => {})
  }, [release])
  useEffect(() => hide, [hide])
  useDidHide(() => {
    hide()
    setMode(null)
    setBusy(false)
    setTag(null)
    setMessageCount(0)
    setStatus('')
  })

  async function toggle (next: Mode) {
    const stamp = ++generation.current
    setBusy(true)
    setTag(null)
    setMessageCount(0)
    try {
      if (active.current) {
        await release()
        if (stamp === generation.current) setStatus('已停止 NFC')
      } else if (next === 'reader') {
        const reader = Taro.getNFCAdapter()
        adapter.current = reader
        active.current = next
        reader.onDiscovered(found)
        reader.getNdef().onNdefMessage(ndefReceived)
        setStatus(ndefOnly ? '按系统提示将 iPhone 顶部贴近标签' : '请将测试标签贴近手机')
        await reader.startDiscovery()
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

  async function run(task: () => Promise<string>) {
    if (busy) return
    const stamp = generation.current
    setBusy(true)
    try {
      const result = await task()
      if (stamp === generation.current) setStatus(result)
    } catch (error) {
      if (stamp === generation.current) showError(error)
    } finally {
      if (stamp === generation.current) setBusy(false)
    }
  }

  async function write() {
    if (!adapter.current || active.current !== 'reader') throw Error('请先扫描标签')
    const ndef = adapter.current.getNdef()
    await ndef.connect()
    try {
      await ndef.writeNdefMessage({ texts: ['HTYF NFC'] })
      return ndefOnly ? '已写入测试文本，结束本次读卡后可重新扫描验证' : '已写入测试文本，请移开标签再贴近读取'
    } finally { await ndef.close().catch(() => {}) }
  }

  return <>
    <View className='wifi-panel'>
      <View className='radio-heading'>
        <Text className='wifi-title'>标签读写</Text>
        <Text className={supported ? 'radio-state-on' : 'radio-state'}>{!supported ? '设备不支持' : mode === 'reader' ? (ndefOnly && tag ? '已读取' : '扫描中') : '待扫描'}</Text>
      </View>
      <Text className='wifi-help'>{!supported ? '请使用支持 NFC 的 iPhone 或 Android 真机，并更新已接入 NFC 的宿主应用。模拟器无法读卡。' :
        ndefOnly ? 'iPhone 每次扫描一张 NDEF 标签。写入将覆盖原内容，确认后请再次贴近同一张测试标签。' :
          '读卡后可检查 NDEF 消息。写入会覆盖原内容，请只使用自己的测试标签。'}</Text>
      <Button className='radio-button' disabled={!supported || busy || mode === 'hce'} onClick={() => toggle('reader')}>
        {mode === 'reader' ? '停止读卡' : '扫描 NFC 标签'}
      </Button>
      <Button className='radio-button' disabled={busy || mode !== 'reader' || !tag?.techs.includes('Ndef') || (ndefOnly && !tag?.id?.byteLength)} onClick={() => run(write)}>写入测试文本 HTYF NFC</Button>
      {ndefOnly && tag && !tag.id?.byteLength && <Text className='wifi-help'>已读到 NDEF 数据，系统未提供标签标识，本次不能核对写入目标。</Text>}
      {mode === 'reader' && <Text className='wifi-help'>已收到 {messageCount} 次 NDEF 消息</Text>}
    </View>
    <View className='wifi-panel'>
      <View className='radio-heading'>
        <Text className='wifi-title'>HCE 卡模拟</Text>
        <Text className={emulation ? 'radio-state-on' : 'radio-state'}>{!emulation ? '暂不可用' : mode === 'hce' ? '模拟中' : '未开启'}</Text>
      </View>
      <Text className='wifi-help'>{emulation ? '在前台模拟测试卡，收到指令后通过 sendHCEMessage 回复。' : '需 Android 真机支持 HCE，并由宿主启用非支付卡模拟。'}</Text>
      <Button className='radio-button' disabled={busy || !Taro.canIUse('getHCEState')}
        onClick={() => run(async () => { await Taro.getHCEState(); return '卡模拟可用' })}>检查卡模拟状态</Button>
      <Button className='radio-button' disabled={!emulation || busy || mode === 'reader'} onClick={() => toggle('hce')}>
        {mode === 'hce' ? '停止卡模拟' : '开启 NFC 卡模拟'}
      </Button>
    </View>
    {!!status && <Text className='radio-result' selectable>{status}</Text>}
    <View className='wifi-panel'>
      <NfcTools ndefOnly={ndefOnly} tag={tag} adapter={adapter.current} busy={busy} run={run} />
    </View>
  </>
}
