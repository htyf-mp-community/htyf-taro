import { useEffect, useRef, useState } from 'react'
import Taro from '@tarojs/taro'
import { Button, Input, Text, View } from '@tarojs/components'

export default function WifiPanel () {
  const [started, setStarted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [connection, setConnection] = useState('')
  const [lastEvent, setLastEvent] = useState('')
  const [networks, setNetworks] = useState<Taro.WifiInfo[]>([])
  const [ssid, setSsid] = useState('')
  const [password, setPassword] = useState('')
  const mounted = useRef(true)
  const owns = useRef(false)
  const listing = Taro.canIUse('getWifiList')
  const manual = Taro.canIUse('connectWifi.object.maunal')
  const canJoin = Taro.canIUse('connectWifi')

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      if (owns.current) void Taro.stopWifi().catch(() => {})
      owns.current = false
    }
  }, [])

  useEffect(() => {
    if (!started) return
    const detail: Taro.onWifiConnected.Callback = ({ wifi }) => setConnection('当前网络 ' + wifi.SSID)
    const changed: Taro.onWifiConnectedWithPartialInfo.Callback = ({ wifi }) => setLastEvent('切换到 ' + wifi.SSID)
    const results: Taro.onGetWifiList.Callback = ({ wifiList }) => setNetworks(wifiList)
    Taro.onWifiConnected(detail)
    Taro.onWifiConnectedWithPartialInfo(changed)
    if (listing) Taro.onGetWifiList(results)
    return () => {
      Taro.offWifiConnected(detail)
      Taro.offWifiConnectedWithPartialInfo(changed)
      if (listing) Taro.offGetWifiList(results)
    }
  }, [started, listing])

  async function run (operation: () => Promise<string>) {
    if (busy) return
    setBusy(true)
    setStatus('等待系统响应')
    try {
      const message = await operation()
      if (mounted.current) setStatus(message)
    } catch (error) {
      const e = error as { errCode?: number, errMsg?: string }
      if (mounted.current) setStatus(e.errCode === 12007 ? '请在小程序和系统设置中允许精确位置，并确认连接请求' :
        e.errCode === 12005 ? '请打开系统 Wi-Fi' : e.errCode === 12006 ? '请打开系统定位开关' :
          e.errCode === 12003 ? '连接超时，请确认系统已连接到目标网络' : e.errMsg || '操作失败')
    } finally {
      if (mounted.current) setBusy(false)
    }
  }

  function read (partialInfo: boolean) {
    return run(async () => {
      setConnection('')
      await Taro.getConnectedWifi({ partialInfo, success: ({ wifi }) => {
        if (mounted.current) setConnection('当前网络 ' + wifi.SSID +
          (partialInfo ? '' : ' · ' + (wifi.secure ? '加密' : '开放') + (wifi.frequency ? ' · ' + wifi.frequency + ' MHz' : '')))
      } })
      return partialInfo ? '已获取精简信息' : '已获取当前连接'
    })
  }

  function join (maunal: boolean) {
    return run(async () => {
      const request = { SSID: ssid, password: maunal ? '' : password, maunal, partialInfo: true }
      setPassword('')
      setConnection('')
      await Taro.connectWifi(request)
      if (mounted.current) setConnection('当前网络 ' + request.SSID)
      return '已确认连接'
    })
  }

  const enabled = Taro.canIUse('startWifi')
  return (
    <View className='wifi-panel'>
      <Text className='wifi-title'>Wi-Fi 连接</Text>
      <Text className='wifi-help'>{enabled ? '读取网络需要精确位置授权。停止模块不会断开设备连接。' : '请更新宿主以使用 Wi-Fi 模块。'}</Text>
      {!started && <Button disabled={!enabled || busy} type='primary' onClick={() => run(async () => {
        await Taro.startWifi()
        if (!mounted.current) {
          await Taro.stopWifi()
          return ''
        }
        owns.current = true
        setStarted(true)
        return 'Wi-Fi 模块已启动'
      })}>启动 Wi-Fi</Button>}
      {started && <>
        <Button disabled={busy} onClick={() => read(false)}>查询当前连接</Button>
        <Button disabled={busy} onClick={() => read(true)}>查询精简信息</Button>
        {listing && <Button disabled={busy} onClick={() => run(async () => {
          setNetworks([])
          await Taro.getWifiList()
          return '已刷新附近网络'
        })}>获取附近 Wi-Fi</Button>}
        {networks.map(item => <Button key={item.BSSID} disabled={busy} onClick={() => {
          setSsid(item.SSID)
          setPassword('')
        }}>{item.SSID} · {item.secure ? '加密' : '开放'} · {item.signalStrength}%</Button>)}
        {(canJoin || manual) && <>
          <Input placeholder='目标 Wi-Fi 名称' value={ssid} disabled={busy}
            onInput={e => { setSsid(e.detail.value); setPassword('') }} />
          {canJoin && <>
            <Input password placeholder='密码，开放网络留空' value={password} disabled={busy} onInput={e => setPassword(e.detail.value)} />
            <Text className='wifi-help'>{manual ? '连接时系统会询问是否保存网络。' : '由系统确认临时加入此网络。'}</Text>
            <Button type='primary' disabled={busy || !ssid} onClick={() => join(false)}>连接指定网络</Button>
          </>}
          {manual && <Button disabled={busy || !ssid} onClick={() => join(true)}>在系统设置中连接</Button>}
        </>}
        <Button disabled={busy} onClick={() => run(async () => {
          await Taro.stopWifi()
          owns.current = false
          setStarted(false)
          setNetworks([])
          setSsid('')
          setPassword('')
          setConnection('')
          setLastEvent('')
          return 'Wi-Fi 模块已停止'
        })}>停止 Wi-Fi 模块</Button>
      </>}
      {!!connection && <Text className='wifi-current'>{connection}</Text>}
      {!!lastEvent && <Text>{lastEvent}</Text>}
      {!!status && <Text className='wifi-help'>{status}</Text>}
    </View>
  )
}
