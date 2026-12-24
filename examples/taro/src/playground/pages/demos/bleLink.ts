import Taro from '@tarojs/taro'
import { accepted, characteristicId, goodbye, hello, makeCode, packets, parseCode, receiver, utf8 } from './bleProtocol'

export type Role = 'central' | 'peripheral'
type Events = {
  status: (text: string, code?: string) => void
  ready: () => void
  receive: (text: string) => void
  end: (reason: string) => void
}

const same = (a: string, b: string) => a.toUpperCase() === b.toUpperCase()
const control = (type: number, ticket = '') => new Uint8Array([type, ...utf8(ticket)]).buffer
const closed = '连接已结束'
const disconnected = '对方已断开，请重新出示连接码'
function describe(error: unknown) {
  const { errCode, errMsg } = (error || {}) as { errCode?: number, errMsg?: string }
  if (/cancel/i.test(errMsg || '')) return '已取消扫码'
  if (errCode === 10001) return '请开启蓝牙并允许访问附近设备'
  if (errCode === 10009) return '此设备不支持当前蓝牙模式，请尝试交换角色'
  if (errCode) return '蓝牙操作失败（' + errCode + '），请检查权限后重试'
  if (error instanceof Error) return error.message
  return '连接失败，请检查相机与蓝牙权限'
}

// Own the adapter for a single foreground session. All listeners belong to
// this instance, including those installed before a native promise resolves.
export class BleLink {
  private serviceId = ''
  private ticket = ''
  private deviceId = ''
  private peerId = ''
  private server?: Taro.BLEPeripheralServer
  private open = false
  private scanning = false
  private cancelSearch?: () => void
  private timer?: ReturnType<typeof setTimeout>
  private off: Array<() => void> = []
  private connected = false
  private closing = false
  private sending = false
  private read = receiver()

  constructor(readonly role: Role, private events: Events) {}

  private check() {
    if (this.closing) throw Error(closed)
  }

  private deadline(ms: number, reason: string) {
    clearTimeout(this.timer)
    this.timer = setTimeout(() => void this.close(reason), ms)
  }

  async start() {
    try {
      const host = this.role === 'peripheral'
      this.events.status(host ? '正在创建连接码…' : '请扫描另一台手机的连接码')
      if (host && !Taro.canIUse('BLEPeripheralServer.writeCharacteristicValue.object.peerId')) {
        throw Error('当前宿主不支持定向蓝牙通知，请更新红糖云服或改用扫码端')
      }
      const code = host
        ? makeCode((await Taro.getRandomValues({ length: 24 })).randomValues)
        : (await Taro.scanCode({ onlyFromCamera: true, scanType: ['qrCode'] })).result
      this.check()
      const { serviceId, ticket } = parseCode(code)
      this.serviceId = serviceId
      this.ticket = ticket
      if (!host) {
        const result = await Taro.showModal({
          title: '连接附近的手机？', content: '请核对对方屏幕上的连接标识 ' + serviceId.slice(0, 8) + '，一致后再连接。',
          confirmText: '连接'
        })
        this.check()
        if (!result.confirm) return this.close('已取消连接')
      }
      this.events.status('正在开启蓝牙…')
      this.open = true
      await Taro.openBluetoothAdapter(host ? { mode: 'peripheral' } : {})
      this.check()
      const state = ({ available }: Taro.onBluetoothAdapterStateChange.CallbackResult) => {
        if (!available) void this.close('蓝牙已关闭')
      }
      Taro.onBluetoothAdapterStateChange(state)
      this.off.push(() => Taro.offBluetoothAdapterStateChange(state))
      if (host) await this.broadcast(code)
      else await this.connect()
    } catch (error) { await this.close(describe(error)) }
  }

  private async broadcast(code: string) {
    const { serviceId } = this
    const { server } = await Taro.createBLEPeripheralServer()
    if (this.closing) { await server.close(); return }
    this.server = server
    server.onCharacteristicWriteRequest(event => {
      if (this.closing) return
      const { callbackId, value, peerId } = event as typeof event & { peerId?: string }
      // Complete ATT requests promptly, even when they do not belong to this session.
      const reply = server.writeCharacteristicValue({ serviceId, characteristicId, callbackId, value, needNotify: false })
      if (!peerId || (this.peerId && this.peerId !== peerId)) {
        void reply.catch(() => {})
        return
      }
      void reply.then(() => this.receive(value, peerId)).catch(e => {
        if (this.peerId === peerId) void this.close(describe(e))
      })
    })
    this.off.push(() => server.offCharacteristicWriteRequest())
    server.onCharacteristicUnsubscribed(event => {
      const { peerId } = event as typeof event & { peerId?: string }
      if (this.peerId && peerId === this.peerId) void this.close(disconnected)
    })
    this.off.push(() => server.offCharacteristicUnsubscribed())
    await server.addService({ service: { uuid: serviceId, characteristics: [{
      uuid: characteristicId, properties: { write: true, notify: true },
      permission: { writeable: true }, value: new Uint8Array([0]).buffer
    }] } })
    this.check()
    await server.startAdvertising({ advertiseRequest: { serviceUuids: [serviceId] } })
    this.check()
    if (!this.connected) {
      this.events.status('请用另一台手机扫码，连接码 2 分钟内有效', code)
      this.deadline(120000, '连接码已过期，请重新出示')
    }
  }

  private async discover() {
    let match!: (id: string) => void
    const found = new Promise<string>(resolve => { match = resolve })
    const listener = ({ devices }: Taro.onBluetoothDeviceFound.CallbackResult) => {
      const peer = devices.find(d => d.deviceId && d.connectable !== false &&
        d.advertisServiceUUIDs?.some(id => same(id, this.serviceId)))
      if (peer) match(peer.deviceId)
    }
    Taro.onBluetoothDeviceFound(listener)
    this.cancelSearch = () => {
      this.cancelSearch = undefined
      match('')
      Taro.offBluetoothDeviceFound(listener)
    }
    this.scanning = true
    this.deadline(15000, '未找到对应手机，请靠近并重新扫码')
    try {
      await Taro.startBluetoothDevicesDiscovery({ services: [this.serviceId] })
      return await found
    } finally {
      this.cancelSearch?.()
      if (this.scanning) {
        this.scanning = false
        await Taro.stopBluetoothDevicesDiscovery({})
      }
    }
  }

  private async connect() {
    this.events.status('正在查找 ' + this.serviceId.slice(0, 8) + '…')
    const deviceId = await this.discover()
    this.check()
    this.deviceId = deviceId
    this.deadline(25000, '连接超时，请重新扫码')
    this.events.status('正在连接并验证双向通信…')
    const changed = (e: Taro.onBLEConnectionStateChange.CallbackResult) => {
      if (same(e.deviceId, deviceId) && !e.connected) void this.close(disconnected)
    }
    Taro.onBLEConnectionStateChange(changed)
    this.off.push(() => Taro.offBLEConnectionStateChange(changed))
    await Taro.createBLEConnection({ deviceId, timeout: 10000 })
    this.check()
    const { services } = await Taro.getBLEDeviceServices({ deviceId })
    this.check()
    const serviceId = services.find(s => same(s.uuid, this.serviceId))?.uuid
    if (!serviceId) throw Error('连接码已失效，请重新扫码')
    this.serviceId = serviceId
    const { characteristics } = await Taro.getBLEDeviceCharacteristics({ deviceId, serviceId })
    this.check()
    if (!characteristics.some(c => same(c.uuid, characteristicId) && c.properties.write && c.properties.notify)) {
      throw Error('对方未提供可写入和通知的蓝牙特征')
    }
    const onValue = (e: Taro.onBLECharacteristicValueChange.CallbackResult) => {
      if (same(e.deviceId, deviceId) && same(e.serviceId, serviceId) && same(e.characteristicId, characteristicId)) {
        void this.receive(e.value).catch(error => this.close(describe(error)))
      }
    }
    Taro.onBLECharacteristicValueChange(onValue)
    this.off.push(() => Taro.offBLECharacteristicValueChange(onValue))
    await Taro.notifyBLECharacteristicValueChange({ deviceId, serviceId, characteristicId, state: true })
    this.check()
    this.deadline(8000, '对方未确认连接，请重新扫码')
    await this.write(control(hello, this.ticket))
  }

  private write(value: ArrayBuffer) {
    const { serviceId, deviceId, server } = this
    if (server) {
      if (!this.peerId) throw Error(disconnected)
      const notification = { serviceId, characteristicId, value, needNotify: true, peerId: this.peerId }
      return server.writeCharacteristicValue(notification)
    }
    return Taro.writeBLECharacteristicValue({ deviceId, serviceId, characteristicId, value, writeType: 'write' })
  }

  private async receive(value: ArrayBuffer, peerId?: string) {
    if (this.closing || (this.server && (!peerId || (this.peerId && peerId !== this.peerId)))) return
    const data = new Uint8Array(value)
    if (!this.connected) {
      if (this.server) {
        const expected = new Uint8Array(control(hello, this.ticket))
        if (data.length !== expected.length || !data.every((b, i) => expected[i] === b)) return
        // Claim the subscription before yielding. A simultaneous second hello cannot win.
        if (this.peerId || !peerId) return
        this.peerId = peerId
        this.ticket = ''
        await this.server.stopAdvertising()
        this.check()
        await this.write(control(accepted))
        this.check()
      } else if (data.length !== 1 || data[0] !== accepted) return
      clearTimeout(this.timer)
      this.connected = true
      this.events.ready()
      return
    }
    if (data.length === 1 && data[0] === goodbye) return this.close(disconnected)
    const text = this.read(data)
    if (text) this.events.receive(text)
  }

  async send(text: string) {
    if (!this.connected || this.closing || this.sending) return false
    this.sending = true
    try {
      for (const frame of packets(text)) {
        this.check()
        await this.write(frame)
      }
      return !this.closing
    } catch (error) {
      await this.close(describe(error))
      return false
    } finally { this.sending = false }
  }

  async close(reason = closed) {
    if (this.closing) return
    this.closing = true
    clearTimeout(this.timer)
    this.cancelSearch?.()
    for (const remove of this.off) { try { remove() } catch {} }
    if (this.scanning) {
      this.scanning = false
      await Taro.stopBluetoothDevicesDiscovery({}).catch(() => {})
    }
    if (this.connected && reason === closed && !this.sending) {
      await this.write(control(goodbye)).catch(() => {})
    }
    if (this.server) await this.server.close().catch(() => {})
    if (this.deviceId) await Taro.closeBLEConnection({ deviceId: this.deviceId }).catch(() => {})
    if (this.open) await Taro.closeBluetoothAdapter({}).catch(() => {})
    this.events.end(reason)
  }
}
