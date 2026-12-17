import { useState } from 'react'
import Taro from '@tarojs/taro'
import { Button, Input, Text, View } from '@tarojs/components'
import './index.scss'

type Tag = Taro.NFCAdapter.onDiscovered.CallbackResult
const technologies = {
  Ndef: (a: Taro.NFCAdapter) => a.getNdef(),
  NfcA: (a: Taro.NFCAdapter) => a.getNfcA(),
  NfcB: (a: Taro.NFCAdapter) => a.getNfcB(),
  NfcF: (a: Taro.NFCAdapter) => a.getNfcF(),
  NfcV: (a: Taro.NFCAdapter) => a.getNfcV(),
  IsoDep: (a: Taro.NFCAdapter) => a.getIsoDep(),
  MifareClassic: (a: Taro.NFCAdapter) => a.getMifareClassic(),
  MifareUltralight: (a: Taro.NFCAdapter) => a.getMifareUltralight()
}
type Kind = keyof typeof technologies

function hex(data?: ArrayBuffer) {
  if (!data?.byteLength) return '无'
  return Array.from(new Uint8Array(data).slice(0, 64), v => v.toString(16).padStart(2, '0')).join(' ') +
    (data.byteLength > 64 ? ' …' : '')
}

function payload(record: Tag['messages'][number]) {
  const data = new Uint8Array(record.payload)
  // Text record with UTF-8 encoding. Other payloads are shown as bounded hex.
  if (hex(record.type) === '54' && data.length && !(data[0] & 128)) {
    try {
      const text = data.slice(1 + (data[0] & 63), 256)
      return decodeURIComponent(Array.from(text, b => '%' + b.toString(16).padStart(2, '0')).join(''))
    } catch { /* malformed or truncated text */ }
  }
  return hex(record.payload)
}

export default function NfcTools({ tag, adapter, busy, run, ndefOnly }: {
  ndefOnly: boolean,
  tag: Tag | null, adapter: Taro.NFCAdapter | null, busy: boolean,
  run: (task: () => Promise<string>) => Promise<void>
}) {
  const available = (tag?.techs || []).filter((v): v is Kind => Object.prototype.hasOwnProperty.call(technologies, v))
  const [selected, select] = useState<Kind>()
  const [bytes, setBytes] = useState('')
  const kind = selected && available.includes(selected) ? selected : available[0]
  const ready = !!adapter && !!kind && !busy
  async function inspect(send: boolean) {
    if (!adapter || !kind) throw Error('请先扫描支持的标签')
    const reader = technologies[kind](adapter)
    const input = bytes.replace(/\s/g, '')
    if (send) {
      if (!/^(?:[0-9a-f]{2}){1,256}$/i.test(input)) throw Error('请输入 1 至 256 个完整字节')
      const answer = await Taro.showModal({title:'确认发送给测试标签？', content: kind + ' · ' + input})
      if (!answer.confirm) return '已取消'
    }
    await reader.setTimeout({ timeout: 3000 })
    await reader.connect()
    try {
      await reader.isConnected()
      if (!('transceive' in reader)) return kind + ' 已连接并验证，连接已关闭'
      if (send) {
        const data = new Uint8Array(input.match(/../g)!.map(b => parseInt(b, 16))).buffer
        const response = await reader.transceive({ data }) as { data?: ArrayBuffer }
        return '收到响应 ' + hex(response.data)
      }
      const { length } = await reader.getMaxTransceiveLength() as { length?: number }
      const info = [kind, '最大收发 ' + (length ?? '未知') + ' 字节']
      if (kind === 'NfcA') {
        const nfcA = adapter.getNfcA()
        info.push('ATQA ' + hex((await nfcA.getAtqa() as {atqa?: ArrayBuffer}).atqa))
        info.push('SAK ' + (await nfcA.getSak() as {sak?: number}).sak)
      }
      if (kind === 'IsoDep') info.push('历史字节 ' + hex((await adapter.getIsoDep().getHistoricalBytes() as {histBytes?: ArrayBuffer}).histBytes))
      return info.join(' · ')
    } finally { await reader.close().catch(() => {}) }
  }
  return <View>
    <Text className='wifi-title'>标签与通信协议</Text>
    <Text className='wifi-help'>{tag ? '标签 ID · ' + hex(tag.id) : '扫描后可选择标签支持的协议，读取参数或与自有测试标签收发数据。'}</Text>
    {tag?.messages.slice(0, 8).map((record, i) => <Text className='wifi-current' key={i} selectable>{'记录 ' + (i + 1) + ' · ' + payload(record)}</Text>)}
    <View className='radio-tags'>{(Object.keys(technologies) as Kind[]).map(name =>
      <View key={name} className={name === kind ? 'radio-chosen' : 'radio-tag'}
        onClick={() => { if (!busy && available.includes(name)) { select(name); setBytes('') } }}>
        <Text style={{color: name === kind ? '#ffffff' : available.includes(name) ? '#2951c7' : '#63718b'}}>{name}</Text>
      </View>)}</View>
    {ndefOnly && <Text className='wifi-help'>iOS 支持读取和写入 NDEF。读卡后系统会断开连接，底层指令收发和持续连接检测仅在兼容的 Android 设备开放。</Text>}
    <Button className='radio-button' disabled={ndefOnly || !ready} onClick={() => run(() => inspect(false))}>验证连接并读取参数</Button>
    <Input className='radio-input' placeholder='收发数据 · 十六进制' disabled={ndefOnly || !ready || kind === 'Ndef'} value={bytes} onInput={e => setBytes(e.detail.value)} />
    <Button className='radio-button' disabled={ndefOnly || !ready || kind === 'Ndef' || !bytes.trim()} onClick={() => run(() => inspect(true))}>发送并读取响应</Button>
  </View>
}
