import Taro from '@tarojs/taro'
import { View, Text } from '@tarojs/components'
import { featureURL, shortcuts } from './catalog'
import { Badge } from './design'
import './design.scss'

export function DeviceShortcuts() {
  return <View className='kit-devices'>
    {shortcuts.map(([label, id, icon, tone]) => <View key={id} className='kit-device'
      hoverStyle={{ backgroundColor: '#edf3ff' }}
      onClick={() => Taro.navigateTo({ url: featureURL(id) })}>
      <Badge icon={icon} tone={tone} />
      <Text className='kit-device-title'>{label}</Text>
    </View>)}
  </View>
}
