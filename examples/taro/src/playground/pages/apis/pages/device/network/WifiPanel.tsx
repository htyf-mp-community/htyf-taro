import { useEffect, useRef, useState } from 'react'
import Taro from '@tarojs/taro'
import { Button, Input, Text, View } from '@tarojs/components'
import './index.scss'

export default function WifiPanel () {
  const [started, setStarted] = useState(false)
  const [watching, setWatching] = useState(true)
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
    const results: Taro.onGetWifiList.Callback = ({ wifiList }) => {
      setNetworks(wifiList)
      setLastEvent('收到 ' + wifiList.length + ' 个 Wi-Fi 网络')
    }
    if (watching) {
      Taro.onWifiConnected(detail)
      Taro.onWifiConnectedWithPartialInfo(changed)
    }
    if (listing) Taro.onGetWifiList(results)
    return () => {
      if (!Taro.canIUse('startWifi')) return
      if (watching) {
        Taro.offWifiConnected(detail)
        Taro.offWifiConnectedWithPartialInfo(changed)
      }
      if (listing) Taro.offGetWifiList(results)
    }
  }, [started, listing, watching])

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
      const request = { SSID: ssid, password: maunal ? '' : password, maunal,
        ...(Taro.canIUse('connectWifi.object.partialInfo') ? { partialInfo: true } : {}) }
      setPassword('')
      setConnection('')
      await Taro.connectWifi(request)
      if (mounted.current) setConnection('当前网络 ' + request.SSID)
      return '已确认连接'
    })
  }

  const enabled = Taro.canIUse('startWifi')
  const inactive = busy || !started
  const cannotJoin = inactive || !ssid.trim()
  async function toggle() {
    if (!started) {
      await Taro.startWifi()
      if (!mounted.current) {
        await Taro.stopWifi()
        return ''
      }
      owns.current = true
      setWatching(true)
      setStarted(true)
      return 'Wi-Fi 模块已启动'
    }
    await Taro.stopWifi()
    owns.current = false
    setStarted(false)
    setNetworks([])
    setSsid('')
    setPassword('')
    setConnection('')
    setLastEvent('')
    return 'Wi-Fi 模块已停止'
  }

  return <>
    <View className='wifi-panel'>
      <View className='radio-heading'>
        <Text className='wifi-title'>Wi-Fi 模块</Text>
        <Text className={started ? 'radio-state-on' : 'radio-state'}>{!enabled ? '暂不可用' : started ? '运行中' : '未开启'}</Text>
      </View>
      <Text className='wifi-help'>{enabled ? '先启动模块。查询网络需要精确位置授权，停止模块不会断开设备连接。' : '当前宿主没有提供 Wi-Fi 模块。'}</Text>
      <Button className='radio-primary' type='primary' disabled={!enabled || busy} onClick={() => run(toggle)}>{started ? '停止 Wi-Fi 模块' : '启动 Wi-Fi'}</Button>
      {!!status && <Text className='wifi-help'>{status}</Text>}
      {!!connection && <Text className='wifi-current'>{connection}</Text>}
      {!!lastEvent && <Text className='wifi-current'>{lastEvent}</Text>}
    </View>
    <View className='wifi-panel'>
      <Text className='wifi-title'>当前连接与事件</Text>
      <Button className='radio-button' disabled={inactive || !Taro.canIUse('getConnectedWifi')} onClick={() => read(false)}>查询当前连接</Button>
      <Button className='radio-button' disabled={inactive || !Taro.canIUse('getConnectedWifi.object.partialInfo')} onClick={() => read(true)}>查询精简信息</Button>
      <Button className='radio-button' disabled={inactive} onClick={() => {
        setWatching(!watching)
        setLastEvent(watching ? '已停止监听连接变化' : '等待连接变化')
      }}>{started && watching ? '停止监听连接变化' : '监听连接变化'}</Button>
      <Text className='wifi-help'>启动后默认监听完整和精简连接事件，停止或离开本页时取消订阅。</Text>
    </View>
    <View className='wifi-panel'>
      <Text className='wifi-title'>附近网络</Text>
      {!listing && <Text className='wifi-help'>当前环境不支持扫描附近网络。可在下方填写 Wi-Fi 名称。</Text>}
      <Button className='radio-button' disabled={inactive || !listing} onClick={() => run(async () => {
        setNetworks([])
        await Taro.getWifiList()
        return '扫描完成，列表由 onGetWifiList 返回'
      })}>获取附近 Wi-Fi</Button>
      {networks.map(item => <Button key={item.BSSID} className='radio-button' disabled={inactive} onClick={() => {
        setSsid(item.SSID)
        setPassword('')
      }}>{item.SSID} · {item.secure ? '加密' : '开放'} · {item.signalStrength}%</Button>)}
      <Button className='radio-button' onClick={() => Taro.navigateTo({ url: '/playground/pages/demos/example?external=setWifiList' })}>查看 setWifiList 回调条件</Button>
    </View>
    <View className='wifi-panel'>
      <Text className='wifi-title'>加入网络</Text>
      <Text className='wifi-help'>{canJoin ? '请使用自己的测试网络，连接请求由系统确认。' : '当前环境不支持直接连接。'}</Text>
      <Input className='radio-input' placeholder='目标 Wi-Fi 名称' value={ssid} disabled={inactive || !(canJoin || manual)}
        onInput={e => { setSsid(e.detail.value); setPassword('') }} />
      <Input className='radio-input' password placeholder='密码，开放网络留空' value={password} disabled={inactive || !canJoin}
        onInput={e => setPassword(e.detail.value)} />
      <Button className='radio-button' disabled={cannotJoin || !canJoin} onClick={() => join(false)}>连接指定网络</Button>
      <Button className='radio-button' disabled={cannotJoin || !manual} onClick={() => join(true)}>在系统设置中连接</Button>
      {!manual && <Text className='wifi-help'>当前平台不支持从小程序跳转到系统设置手动连接。</Text>}
    </View>
  </>
}
