const assert = require('node:assert/strict')
const { mock } = require('node:test')
const tick = () => new Promise(resolve => setImmediate(resolve))

// Exercise two independent copies of the demo controller. Only the radio,
// camera and system dialogs are replaced. Deliver discovery before start resolves.
module.exports = async function checkBleLink(read, protocol) {
  const { parseCode, makeCode, packets, receiver, characteristicId } = protocol
  const sample = makeCode(new Uint8Array(24).buffer)
  assert.throws(() => parseCode('https://example.org/' + sample))
  assert.throws(() => parseCode(sample + '0'))
  assert.throws(() => parseCode(sample.replace('BLE:1', 'BLE:2')))
  assert.throws(() => packets('测'.repeat(171)))
  const bad = receiver()
  assert.throws(() => bad(new Uint8Array(packets('a'.repeat(50))[1])))
  const long = 'a'.repeat(16) + '📱' + '互发'.repeat(82)
  assert.equal(Buffer.byteLength(long), 512)
  const frames = packets(long)
  assert(frames.every(frame => frame.byteLength <= 20))
  const readFrame = receiver()
  assert.equal(frames.map(frame => readFrame(new Uint8Array(frame))).join(''), long)

  function phone(role, isAndroid) {
    const handlers = {}
    const received = []
    const log = []
    const api = {
      canIUse: key => key === 'onBLEPeripheralConnectionStateChanged' ? isAndroid : true,
      async openBluetoothAdapter(opts) { log.push(opts.mode || 'central') },
      async closeBluetoothAdapter() { log.push('close') }
    }
    for (const event of ['BluetoothAdapterStateChange', 'BLEConnectionStateChange', 'BLECharacteristicValueChange',
      'BluetoothDeviceFound', 'BLEPeripheralConnectionStateChanged']) {
      api['on' + event] = fn => { handlers[event] = fn }
      api['off' + event] = fn => { assert.equal(handlers[event], fn); delete handlers[event] }
    }
    const { BleLink } = read('demos/bleLink.ts', { '@tarojs/taro': { default: api } })
    const state = { api, log, handlers, received }
    state.link = new BleLink(role, {
      status(text, code) { state.code = code },
      ready() { log.push('ready') },
      receive: text => received.push(text),
      end(reason) { state.reason = reason }
    })
    return state
  }

  const legacy = phone('peripheral', false)
  legacy.api.canIUse = () => false
  await legacy.link.start()
  assert.match(legacy.reason, /不支持定向蓝牙通知/)
  assert(!legacy.log.includes('peripheral'))

  for (const mode of ['android', 'ios', 'closeHost', 'closeClient', 'expire']) {
    const androidHost = mode === 'android' || mode === 'closeHost'
    const host = phone('peripheral', androidHost)
    const client = phone('central', !androidHost)
    const deviceId = androidHost ? 'iOS-local-uuid' : '11:22:33:44:55:66'
    let target, write, unsubscribed, advertising, replies = 0
    const server = {
      onCharacteristicWriteRequest(fn) { write = fn },
      offCharacteristicWriteRequest() { write = null },
      onCharacteristicUnsubscribed(fn) { unsubscribed = fn },
      offCharacteristicUnsubscribed() { unsubscribed = null },
      async addService({ service }) {
        target = { deviceId, serviceId: service.uuid.toLowerCase(), characteristicId }
        assert.deepEqual(service.characteristics[0].properties, { write: true, notify: true })
      },
      async startAdvertising({ advertiseRequest }) { advertising = advertiseRequest.serviceUuids },
      async stopAdvertising() { advertising = null },
      async writeCharacteristicValue({ callbackId, needNotify, value, peerId }) {
        assert(value.byteLength <= 20)
        if (!needNotify) { assert.equal(callbackId, ++replies); return }
        assert.equal(peerId, 'paired')
        client.handlers.BLECharacteristicValueChange({ ...target, value })
      },
      async close() { host.log.push('server closed') }
    }
    Object.assign(host.api, {
      async getRandomValues({ length }) { return { randomValues: new Uint8Array(length).fill(androidHost ? 6 : 12).buffer } },
      async createBLEPeripheralServer() { return { server } }
    })
    let callbackId = 0
    Object.assign(client.api, {
      async scanCode(options) {
        assert.deepEqual(options, { onlyFromCamera: true, scanType: ['qrCode'] })
        return { result: host.code }
      },
      async showModal({ content }) { assert(content.includes(advertising[0].slice(0, 8))); return { confirm: true } },
      async startBluetoothDevicesDiscovery({ services }) {
        assert.deepEqual(services, advertising)
        client.handlers.BluetoothDeviceFound({ devices: [
          { deviceId: 'unrelated', advertisServiceUUIDs: [characteristicId] },
          { deviceId, advertisServiceUUIDs: [target.serviceId] }
        ] })
      },
      async stopBluetoothDevicesDiscovery() { client.log.push('stop') },
      async createBLEConnection(opts) { assert.equal(opts.deviceId, deviceId); client.log.push('connect') },
      async getBLEDeviceServices() { return { services: [{ uuid: target.serviceId }] } },
      async getBLEDeviceCharacteristics() { return { characteristics: [{ uuid: characteristicId.toLowerCase(), properties: { write: true, notify: true } }] } },
      async notifyBLECharacteristicValueChange(opts) { assert.deepEqual(opts, { ...target, state: true }); client.log.push('notify') },
      async writeBLECharacteristicValue({ value, ...opts }) {
        assert.deepEqual(opts, { ...target, writeType: 'write' })
        write({ callbackId: ++callbackId, value, peerId: 'paired' })
        if (!host.log.includes('ready')) write({ callbackId: ++callbackId, value, peerId: 'other' })
      },
      async closeBLEConnection() { client.log.push('disconnect') }
    })
    try {
      if (mode === 'expire') mock.timers.enable({ apis: ['setTimeout'] })
      await host.link.start()
      assert.equal(parseCode(host.code).serviceId, advertising[0])
      if (mode === 'expire') {
        mock.timers.tick(120000)
        await tick()
        assert.match(host.reason, /过期/)
        assert.equal(write, null)
        assert.deepEqual(host.handlers, {})
        continue
      }
      // An unrelated write cannot complete the handshake.
      write({ callbackId: ++callbackId, value: Uint8Array.of(1, 0).buffer })
      await tick()
      assert(!host.log.includes('ready'))
      await client.link.start()
      await tick()
      assert.deepEqual(client.log, ['central', 'stop', 'connect', 'notify', 'ready'])
      assert.deepEqual(host.log, ['peripheral', 'ready'])
      assert.equal(advertising, null)
      client.handlers.BLECharacteristicValueChange({ ...target, deviceId: 'other', value: packets('foreign')[0] })
      write({ callbackId: ++callbackId, peerId: 'other', value: packets('unrelated')[0] })
      unsubscribed({ peerId: 'other' })
      await tick()
      assert.deepEqual(host.received, [])
      const sending = client.link.send(long)
      assert.equal(await client.link.send('duplicate'), false)
      assert(await sending)
      assert(await host.link.send('收到 🎉 这是回复。'))
      await tick()
      assert.equal(replies, callbackId)
      assert.deepEqual(host.received, [long])
      assert.deepEqual(client.received, ['收到 🎉 这是回复。'])
      if (mode === 'closeHost') await host.link.close()
      else if (mode === 'closeClient') await client.link.close()
      else {
        unsubscribed({ peerId: 'paired' })
        client.handlers.BLEConnectionStateChange({ deviceId, connected: false })
      }
      await tick()
      assert.match(host.reason, mode === 'closeHost' ? /结束/ : /断开/)
      assert.match(client.reason, mode === 'closeClient' ? /结束/ : /断开/)
    } finally {
      if (mode === 'expire') mock.timers.reset()
      await host.link.close()
      await client.link.close()
    }
    assert.deepEqual(host.handlers, {})
    assert.deepEqual(client.handlers, {})
    assert.equal(write, null)
    assert(!unsubscribed)
    assert.deepEqual(host.log.slice(-2), ['server closed', 'close'])
    assert.deepEqual(client.log.slice(-2), ['disconnect', 'close'])
  }

  for (const scenario of ['other', 'cancel', 'stop', 'timeout']) {
    const client = phone('central', true)
    client.api.scanCode = async () => ({ result: scenario === 'other' ? 'https://example.org/' : sample })
    client.api.showModal = async () => ({ confirm: scenario !== 'cancel' })
    client.api.startBluetoothDevicesDiscovery = async () => {}
    client.api.stopBluetoothDevicesDiscovery = async () => client.log.push('stop')
    mock.timers.enable({ apis: ['setTimeout'] })
    try {
      const started = client.link.start()
      await tick()
      if (scenario === 'stop') await client.link.close()
      if (scenario === 'timeout') mock.timers.tick(15000)
      await started
      await tick()
    } finally { mock.timers.reset() }
    assert.deepEqual(client.log, ['stop', 'timeout'].includes(scenario) ? ['central', 'stop', 'close'] : [])
    if (scenario === 'timeout') assert.match(client.reason, /未找到/)
    assert.deepEqual(client.handlers, {})
    assert(client.reason)
  }
  console.log('PASS: BLE invitations, bidirectional UTF-8, disconnects, cancellation and expiry')
}
