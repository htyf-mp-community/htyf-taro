import { useCallback, useEffect, useState } from 'react'
import Taro from '@tarojs/taro'
import { Button, Text, View } from '@tarojs/components'

export default function QualityPanel () {
  const [listening, setListening] = useState(false)
  const [notice, setNotice] = useState('')
  const onChange = useCallback(({ networkType, weakNet }: Taro.onNetworkWeakChange.CallbackResult) => {
    const state = networkType === 'none' ? '网络已断开' : weakNet ? '当前为弱网' : '网络已恢复'
    setNotice(networkType + ' · ' + state)
  }, [])
  useEffect(() => {
    if (!listening) return
    Taro.onNetworkWeakChange(onChange)
    return () => Taro.offNetworkWeakChange(onChange)
  }, [listening, onChange])
  if (!Taro.canIUse('onNetworkWeakChange')) return null
  return <View className='page-section'>
    <View>网络质量变化</View>
    <Button onClick={() => {
      setNotice('')
      setListening(previous => !previous)
    }}>{listening ? '停止弱网监听' : '开启弱网监听'}</Button>
    {listening && <Text>{notice || '等待弱网状态变化'}</Text>}
  </View>
}
