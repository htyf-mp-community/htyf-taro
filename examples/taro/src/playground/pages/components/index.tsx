import { View } from '@tarojs/components'
import { Library } from '../demos/Library'
import TabEvents from '../demos/TabEvents'
import '../demos/design.scss'

export default function Components() {
  return <View className='kit-page'>
    <TabEvents />
    <Library isAPI={false} />
  </View>
}
