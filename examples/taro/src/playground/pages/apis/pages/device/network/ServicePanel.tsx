import { useEffect, useRef, useState } from 'react'
import Taro from '@tarojs/taro'
import { Button, Text, View } from '@tarojs/components'

const serviceType = '_airhop-lan-v1._tcp'
type Found = Taro.onLocalServiceFound.CallbackResult

export default function ServicePanel () {
  const [items, setItems] = useState<Found[]>([])
  const [status, setStatus] = useState('')
  const [phase, setPhase] = useState<'idle' | 'pending' | 'running'>('idle')
  const owner = useRef(false)
  const mounted = useRef(true)
  const supported = Taro.canIUse('startLocalServiceDiscovery')

  useEffect(() => {
    mounted.current = true
    if (!supported) return
    function found (item: Found) {
      if (!owner.current || item.serviceType !== serviceType) return
      setItems(old => [...old.filter(row => row.serviceName !== item.serviceName), item])
      setStatus('已发现服务')
    }
    function lost (item: Taro.onLocalServiceLost.CallbackResult) {
      if (!owner.current || item.serviceType !== serviceType) return
      setItems(old => old.filter(row => row.serviceName !== item.serviceName))
      setStatus(item.serviceName + ' 已离开')
    }
    function failed (item: Taro.onLocalServiceResolveFail.CallbackResult) {
      if (owner.current && item.serviceType === serviceType) setStatus(item.serviceName + ' 解析失败')
    }
    function stopped () {
      if (!owner.current) return
      owner.current = false
      setPhase('idle')
      setStatus('已停止查找')
    }
    Taro.onLocalServiceFound(found)
    Taro.onLocalServiceLost(lost)
    Taro.onLocalServiceResolveFail(failed)
    Taro.onLocalServiceDiscoveryStop(stopped)
    return () => {
      mounted.current = false
      Taro.offLocalServiceFound(found)
      Taro.offLocalServiceLost(lost)
      Taro.offLocalServiceResolveFail(failed)
      Taro.offLocalServiceDiscoveryStop(stopped)
      if (owner.current) void Taro.stopLocalServiceDiscovery().catch(() => {})
      owner.current = false
    }
  }, [supported])

  async function toggle () {
    if (phase === 'pending') return
    setPhase('pending')
    try {
      if (owner.current) {
        await Taro.stopLocalServiceDiscovery()
        return
      }
      owner.current = true
      setItems([])
      setStatus('等待授权')
      await Taro.startLocalServiceDiscovery({ serviceType })
      if (mounted.current && owner.current) {
        setPhase('running')
        setStatus('正在查找，最多 30 秒')
      }
    } catch (error) {
      owner.current = false
      if (!mounted.current) return
      setStatus((error as { errMsg?: string }).errMsg || '查找失败')
      setPhase('idle')
    }
  }

  return <View className='page-section'>
    <View>局域网服务发现</View>
    <Text>{supported ? serviceType : '当前宿主未启用本地服务'}</Text>
    {supported && <Button disabled={phase === 'pending'} onClick={toggle}>
      {phase === 'running' ? '停止查找' : '查找本地服务'}
    </Button>}
    <View>{status}</View>
    {items.map(item => <View key={item.serviceName}>
      {item.serviceName} · {item.ip.includes(':') ? '[' + item.ip + ']' : item.ip}:{item.port}
    </View>)}
  </View>
}
