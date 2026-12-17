import { useState } from 'react'
import Taro from '@tarojs/taro'
import { View, Text, Button } from '@tarojs/components'
import { useDemoRefresh } from '../useDemoRefresh'
import './index.scss'

export default function Refresh() {
  const [first, setFirst] = useState(1)
  const { start, stop } = useDemoRefresh(() => {
    setFirst(n => n + 5)
    void Taro.showToast({ title: '已更新', icon: 'none' })
  })

  return (
    <View className='components-page'>
      <View className='components-page__body'>
        <View className='list'>
          {[0, 1, 2, 3, 4].map(offset => (
            <View key={offset} className='list-item'>
              <Text>{first + offset}</Text>
            </View>
          ))}
        </View>
        <View className='list-control'>
          <Button type='primary' className='list-control-btn1' onClick={start}>startPullDownRefresh</Button>
          <Button type='primary' className='list-control-btn2' onClick={stop}>stopPullDownRefresh</Button>
        </View>
      </View>
    </View>
  )
}
