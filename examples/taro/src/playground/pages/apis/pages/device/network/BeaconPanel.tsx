import { useCallback, useEffect, useRef, useState } from 'react'
import Taro from '@tarojs/taro'
import { Button, Input, Text, View } from '@tarojs/components'
import './index.scss'

const help: Record<number, string> = {
  11000: '当前设备不支持 iBeacon',
  11001: '请打开蓝牙并允许访问附近设备',
  11002: '请在小程序和系统设置中允许精确位置',
  11003: '已有搜索任务',
  11004: '当前没有搜索任务',
  11006: '请输入有效的信标 UUID'
}

export default function BeaconPanel () {
  const supported = Taro.canIUse('startBeaconDiscovery')
  const [input, setInput] = useState('')
  const [rows, setRows] = useState<Taro.IBeaconInfo[]>([])
  const [phase, setPhase] = useState<'idle' | 'pending' | 'running'>('idle')
  const [status, setStatus] = useState('')
  const owner = useRef(false)
  const generation = useRef(0)
  const update = useCallback(({ beacons }: Taro.onBeaconUpdate.CallbackResult) => {
    if (!owner.current) return
    setRows(beacons)
    setStatus(beacons.length ? '发现 ' + beacons.length + ' 个信标' : '正在搜索附近信标')
  }, [])
  const change = useCallback(({ available, discovering }: Taro.onBeaconServiceChange.CallbackResult) => {
    if (!owner.current || discovering) return
    owner.current = false
    setRows([])
    setPhase('idle')
    setStatus(available ? '已停止搜索信标' : '信标服务已中断')
  }, [])

  useEffect(() => () => {
    generation.current++
    if (!supported || !Taro.canIUse('offBeaconUpdate')) return
    Taro.offBeaconUpdate(update)
    Taro.offBeaconServiceChange(change)
    if (owner.current) void Taro.stopBeaconDiscovery().catch(() => {})
    owner.current = false
  }, [supported, update, change])

  async function toggle () {
    const stamp = ++generation.current
    setPhase('pending')
    try {
      if (owner.current) {
        await Taro.stopBeaconDiscovery()
        Taro.offBeaconUpdate(update)
        Taro.offBeaconServiceChange(change)
        if (generation.current === stamp) {
          owner.current = false
          setRows([])
          setPhase('idle')
          setStatus('已停止搜索信标')
        }
        return
      }
      const uuids = input.trim().split(/[,，\s]+/)
      Taro.offBeaconUpdate(update)
      Taro.offBeaconServiceChange(change)
      await Taro.startBeaconDiscovery({ uuids })
      if (generation.current !== stamp) {
        await Taro.stopBeaconDiscovery()
        return
      }
      owner.current = true
      Taro.onBeaconUpdate(update)
      Taro.onBeaconServiceChange(change)
      setPhase('running')
      setStatus('正在搜索附近信标')
    } catch (error) {
      if (generation.current !== stamp) return
      owner.current = false
      setPhase('idle')
      setRows([])
      setStatus(help[(error as TaroGeneral.IBeaconError).errCode] || '信标搜索失败，请重试')
    }
  }

  async function refresh () {
    const stamp = generation.current
    try {
      const result = await Taro.getBeacons()
      if (owner.current && stamp === generation.current) {
        setRows(result.beacons)
        setStatus('当前共有 ' + result.beacons.length + ' 个信标')
      }
    } catch {
      if (owner.current && stamp === generation.current) setStatus('读取信标列表失败')
    }
  }

  return <View className='wifi-panel'>
    <Text className='wifi-title'>iBeacon 附近信标</Text>
    <Text className='wifi-help'>{supported ? '输入设备广播的 UUID，多个用逗号分隔。开始搜索时需开启蓝牙并允许精确位置。' : help[11000]}</Text>
    <Input className='radio-input' value={input} disabled={phase !== 'idle'} placeholder='信标 UUID' onInput={e => setInput(e.detail.value)} />
    <Button className='radio-button' disabled={!supported || !input.trim() || phase === 'pending'} onClick={toggle}>
      {phase === 'running' ? '停止搜索信标' : '开始搜索信标'}
    </Button>
    <Button className='radio-button' disabled={phase !== 'running'} onClick={refresh}>获取信标列表</Button>
    {!!status && <Text className='wifi-help'>{status}</Text>}
    {rows.map(row => <View key={row.uuid + ':' + row.major + ':' + row.minor}>
      <Text>{row.uuid}</Text>
      <Text>{'主 ID ' + row.major + ' · 次 ID ' + row.minor + ' · ' + row.rssi + ' dBm'}</Text>
      <Text>{row.accuracy < 0 ? '距离未知' : '估算距离 ' + row.accuracy.toFixed(2) + ' 米'}</Text>
    </View>)}
  </View>
}
