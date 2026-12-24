import { useEffect, useRef, useState } from 'react'
import Taro, { useDidHide } from '@tarojs/taro'
import { Canvas, Input, Text, View } from '@tarojs/components'
import { create } from 'qrcode/lib/core/qrcode'
import { BleLink, type Role } from './bleLink'
import { byteLength, maxBytes, parseCode } from './bleProtocol'
import { Control, Hint } from './shared'

const canvasId = 'bleInvitation'
const side = 210

function Invitation({ code, link }: { code: string, link: BleLink }) {
  useEffect(() => {
    let live = true
    Taro.nextTick(() => {
      if (!live) return
      try {
        const { size, data } = create([{ data: code, mode: 'alphanumeric' }], { errorCorrectionLevel: 'M' }).modules
        const unit = Math.floor(side / (size + 8))
        const origin = Math.floor((side - size * unit) / 2)
        const ctx = Taro.createCanvasContext(canvasId)
        ctx.setFillStyle('#ffffff')
        ctx.fillRect(0, 0, side, side)
        ctx.setFillStyle('#10213b')
        for (let y = 0; y < size; y++) {
          for (let x = 0; x < size; x++) {
            if (data[y * size + x]) ctx.fillRect(origin + x * unit, origin + y * unit, unit, unit)
          }
        }
        ctx.draw()
      } catch { void link.close('连接码绘制失败，请重新出示') }
    })
    return () => { live = false }
  }, [code, link])
  return <View className='ble-code'>
    <Canvas canvasId={canvasId} id={canvasId} style={{ width: side, height: side }} />
    <Text className='ble-token'>连接标识　{parseCode(code).serviceId.slice(0, 8)}</Text>
  </View>
}

type Props = { blocked: boolean, onActive: (active: boolean) => void }
type Message = { id: number, mine: boolean, text: string }

export default function BluetoothLink({ blocked, onActive }: Props) {
  const link = useRef<BleLink | null>(null)
  const serial = useRef(0)
  const [role, setRole] = useState<Role | ''>('')
  const [ready, setReady] = useState(false)
  const [code, setCode] = useState('')
  const [status, setStatus] = useState('')
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [messages, setMessages] = useState<Message[]>([])
  const bytes = byteLength(draft)
  const adapter = Taro.canIUse('openBluetoothAdapter')
  const directed = Taro.canIUse('BLEPeripheralServer.writeCharacteristicValue.object.peerId')
  const host = adapter && directed && Taro.canIUse('createBLEPeripheralServer') && Taro.canIUse('getRandomValues') && Taro.canIUse('createCanvasContext')
  const scan = adapter && Taro.canIUse('scanCode') && Taro.canIUse('createBLEConnection')

  useEffect(() => () => {
    const current = link.current
    link.current = null
    void current?.close()
  }, [])
  useDidHide(() => { void link.current?.close() })

  function record(mine: boolean, text: string) {
    const id = ++serial.current
    setMessages(previous => [{ id, mine, text }, ...previous.slice(0, 19)])
  }

  function start(mode: Role) {
    if (link.current || blocked) return
    const current = new BleLink(mode, {
      status: (text, qr) => {
        if (link.current !== current) return
        setStatus(text)
        setCode(qr || '')
      },
      ready: () => {
        if (link.current !== current) return
        setCode('')
        setReady(true)
        setStatus(mode === 'central' ? '已连接 · 扫码端' : '已连接 · 出码端')
      },
      receive: text => { if (link.current === current) record(false, text) },
      end: reason => {
        if (link.current !== current) return
        link.current = null
        setStatus(reason)
        setReady(false)
        setRole('')
        setCode('')
        setSending(false)
        setDraft('')
        setMessages([])
        onActive(false)
      }
    })
    link.current = current
    onActive(true)
    setRole(mode)
    void current.start()
  }

  async function send() {
    const current = link.current
    if (!current || sending || !bytes || bytes > maxBytes) return
    setSending(true)
    if (await current.send(draft) && link.current === current) {
      record(true, draft)
      setDraft('')
    }
    if (link.current === current) setSending(false)
  }

  return <View className='demo-card'>
    <View className='ble-heading'>
      <Text className='demo-link'>双机扫码互联</Text>
      <Text className={ready ? 'ble-online' : 'ble-mode'}>{ready ? '双向通信' : 'BLE'}</Text>
    </View>
    {!!status && <Text className='demo-hint'>{status}</Text>}
    {!role && <>
      <Hint>两台手机打开本页，一台出示连接码，另一台扫码。连接后双方都能收发消息，无需配对 PIN。</Hint>
      <View className='demo-controls'>
        <Control label='出示连接码' run={() => start('peripheral')} disabled={blocked || !host} />
        <Control label='扫码连接' active run={() => start('central')} disabled={blocked || !scan} />
      </View>
      {blocked && <Hint>请先结束手动操作并关闭下方蓝牙适配器。</Hint>}
      {!host && <Hint>{adapter && !directed
        ? '当前宿主不支持定向蓝牙通知，请更新红糖云服或改用扫码端。'
        : '当前环境不支持生成连接码或蓝牙外设广播。'}</Hint>}
      {!scan && <Hint>当前环境不支持相机扫码或 BLE 连接。</Hint>}
    </>}
    {!!code && link.current && <Invitation code={code} link={link.current} />}
    {ready && <>
      <Input className='demo-input' placeholder='输入测试消息' value={draft} disabled={sending}
        maxlength={maxBytes} onInput={e => setDraft(e.detail.value)} onConfirm={send} confirmType='send' />
      <Hint>{bytes > maxBytes ? '消息过长或包含无效字符，请修改' : bytes + ' / ' + maxBytes + ' 字节 · UTF-8'}</Hint>
    </>}
    {!!role && <View className='demo-controls'>
      <Control label={ready ? '断开连接' : '取消连接'} run={() => link.current?.close()} />
      {ready && <Control label={sending ? '发送中…' : '发送消息'} active run={send} disabled={!bytes || bytes > maxBytes || sending} />}
    </View>}
    <Hint>仅供身边可信设备测试，请勿发送敏感信息。离开本页即断开，记录随连接清空。</Hint>
    {messages.map(m => <View key={m.id} className={m.mine ? 'ble-sent' : 'ble-received'}>
      <Text className='ble-label'>{m.mine ? '我发送' : '收到'} · {byteLength(m.text)} 字节</Text>
      <Text className='ble-message' selectable>{m.text}</Text>
    </View>)}
  </View>
}
