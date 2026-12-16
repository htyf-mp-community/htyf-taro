import { useEffect, useState } from 'react'
import Taro from '@tarojs/taro'
import { View, Button, Text } from '@tarojs/components'
import './index.scss'

type Rect = Taro.getMenuButtonBoundingClientRect.Rect

export default function WindowPage () {
  const available = Taro.canIUse('onMenuButtonBoundingClientRectWeightChange')
  const [rect, setRect] = useState<Rect | null>(null)
  const [tracking, setTracking] = useState(false)
  const [resize, setResize] = useState(false)
  const [changes, setChanges] = useState(0)

  useEffect(() => {
    if (!resize) return
    const notify = () => { void Taro.showToast({ title: '窗口尺寸已变化', icon: 'none' }) }
    Taro.onWindowResize(notify)
    return () => { Taro.offWindowResize(notify) }
  }, [resize])

  useEffect(() => {
    if (!tracking || !available) return
    const update = (next: Rect) => {
      setRect(next)
      setChanges(count => count + 1)
    }
    setRect(Taro.getMenuButtonBoundingClientRect())
    Taro.onMenuButtonBoundingClientRectWeightChange(update)
    return () => { Taro.offMenuButtonBoundingClientRectWeightChange(update) }
  }, [tracking, available])

  return <View className='api-page'>
    <View className='api-page-btns'>
      <Button className='api-page-btns-btn1' disabled={resize} onClick={() => setResize(true)}>Taro.onWindowResize</Button>
      <Button className='api-page-btns-btn2' disabled={!resize} onClick={() => setResize(false)}>Taro.offWindowResize</Button>
    </View>
    {available && <View className='api-page-btns'>
      <Text>右上角胶囊按钮</Text>
      <Text>{rect?.width ? '左 ' + rect.left + '，上 ' + rect.top + '，宽 ' + rect.width + '，高 ' + rect.height : '等待胶囊布局'}</Text>
      <Text>{'位置或尺寸已变化 ' + changes + ' 次'}</Text>
      <Button disabled={tracking} onClick={() => setTracking(true)}>监听胶囊位置</Button>
      <Button disabled={!tracking} onClick={() => setTracking(false)}>停止监听胶囊</Button>
    </View>}
  </View>
}
