import { useState } from 'react'
import { View, Text } from '@tarojs/components'
import { Library } from '../demos/Library'
import TabEvents from '../demos/TabEvents'
import TabBarApis from '../components/tabBarApis/tabBarApis'
import NavigationBarApis from '../components/navigationBarApis/navigationBarApis'
import '../demos/design.scss'

export default function APIs() {
  const [tools, toggle] = useState(false)
  return <View className='kit-page'>
    <TabEvents />
    <Library isAPI>
      <View className='kit-section' onClick={() => toggle(!tools)}>
        <Text className='kit-name'>导航栏与底部菜单调试</Text>
        <Text className='kit-note'>{tools ? '收起' : '展开'}</Text>
      </View>
      {tools && <><TabBarApis /><NavigationBarApis /></>}
    </Library>
  </View>
}
