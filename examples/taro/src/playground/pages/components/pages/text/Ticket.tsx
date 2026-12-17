import { useState } from 'react'
import { View, Text } from '@tarojs/components'

export default function Ticket() {
  const [large, toggle] = useState(false)
  return <View className='components-page__body-example example'>
    <Text className='example-header'>取件号</Text>
    <View className='ticket-panel' id='ticket-switch' onClick={() => toggle(!large)}>
      <Text id='ticket-code' className={large ? 'ticket-number ticket-highlight' : 'ticket-number'}
        style={{ fontSize: large ? 24 : 18 }}>取件号 07</Text>
      <Text className='ticket-help'>点击卡片放大取件号，再次点击还原</Text>
    </View>
  </View>
}
