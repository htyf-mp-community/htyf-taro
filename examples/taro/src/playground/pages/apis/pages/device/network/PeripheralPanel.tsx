import { useCallback, useEffect, useRef, useState } from 'react'
import Taro, { useDidHide } from '@tarojs/taro'
import { Button, Text, View } from '@tarojs/components'

const serviceId = 'E3596121-74EF-4312-9885-E0500281C564'
const characteristicId = 'E3596122-74EF-4312-9885-E0500281C564'
const properties = { read: true, write: true, notify: true }
const permission = { readable: true, writeable: true }

export default function PeripheralPanel () {
  const supported = Taro.canIUse('createBLEPeripheralServer')
  const [running, setRunning] = useState(false)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const server = useRef<Taro.BLEPeripheralServer | null>(null)
  const generation = useRef(0)
  const connection = useCallback(({ connected }: Taro.onBLEPeripheralConnectionStateChanged.CallbackResult) => {
    if (server.current) setStatus(connected ? '设备已连接' : '设备已断开')
  }, [])
  const release = useCallback(async () => {
    const instance = server.current
    server.current = null
    if (!instance) return
    if (Taro.canIUse('onBLEPeripheralConnectionStateChanged')) Taro.offBLEPeripheralConnectionStateChanged(connection)
    instance.offCharacteristicReadRequest()
    instance.offCharacteristicWriteRequest()
    if (Taro.canIUse('BLEPeripheralServer.onCharacteristicSubscribed')) {
      instance.offCharacteristicSubscribed()
      instance.offCharacteristicUnsubscribed()
    }
    try {
      await instance.stopAdvertising()
      await instance.removeService({ serviceId })
    } finally {
      await instance.close()
    }
  }, [connection])
  useEffect(() => () => {
    generation.current++
    void release().catch(() => {})
  }, [release])
  useDidHide(() => {
    generation.current++
    void release().catch(() => {})
    setRunning(false)
    setBusy(false)
    setStatus('')
  })

  async function toggle () {
    const stamp = ++generation.current
    const active = () => generation.current === stamp
    const report = (text: string) => { if (active()) setStatus(text) }
    setBusy(true)
    try {
      if (server.current) {
        await release()
        report('已停止广播并关闭服务')
        return
      }
      await Taro.openBluetoothAdapter({ mode: 'peripheral' })
      if (!active()) return
      const { server: instance } = await Taro.createBLEPeripheralServer()
      if (!active()) return await instance.close()
      server.current = instance
      let value = new Uint8Array([1]).buffer
      function reply (callbackId: number, data: ArrayBuffer) {
        void instance.writeCharacteristicValue({ serviceId, characteristicId, callbackId, value: data, needNotify: false })
          .catch(() => report('请求已失效'))
      }
      instance.onCharacteristicReadRequest(({ callbackId }) => {
        reply(callbackId, value)
        report('设备读取了 ' + value.byteLength + ' 字节')
      })
      instance.onCharacteristicWriteRequest(({ callbackId, value: data }) => {
        value = data
        reply(callbackId, data)
        report('设备写入了 ' + data.byteLength + ' 字节')
      })
      if (Taro.canIUse('onBLEPeripheralConnectionStateChanged')) Taro.onBLEPeripheralConnectionStateChanged(connection)
      if (Taro.canIUse('BLEPeripheralServer.onCharacteristicSubscribed')) {
        instance.onCharacteristicSubscribed(() => report('设备已订阅'))
        instance.onCharacteristicUnsubscribed(() => report('设备已取消订阅'))
      }
      await instance.addService({ service: { uuid: serviceId, characteristics: [
        { uuid: characteristicId, properties, permission, value }
      ] } })
      if (!active()) return
      await instance.startAdvertising({ advertiseRequest: { serviceUuids: [serviceId] } })
      report('正在广播，可用另一台设备连接')
    } catch (error) {
      if (!active()) return
      await release().catch(() => {})
      report('蓝牙外设操作失败 ' + ((error as TaroGeneral.BluetoothError).errCode || ''))
    } finally {
      if (active()) {
        setRunning(!!server.current)
        setBusy(false)
      }
    }
  }

  return <View className='api-page__body'>
    <Text>蓝牙外设</Text>
    <Text>{supported ? '开启后，附近设备可读写同一份临时数据。仅用于测试，请勿写入个人信息。离开本页会关闭服务。' : '当前环境不支持蓝牙外设'}</Text>
    <Button disabled={!supported || busy} onClick={toggle}>{running ? '停止广播并关闭' : '创建服务并广播'}</Button>
    {running && <Text>服务 UUID {serviceId}</Text>}
    {running && <Text>读写特征 UUID {characteristicId}</Text>}
    {!!status && <Text>{status}</Text>}
  </View>
}
