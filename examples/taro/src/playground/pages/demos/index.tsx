import { useRouter } from '@tarojs/taro'
import { View } from '@tarojs/components'
import { Library } from './Library'

export default function Directory() {
  const { kind, search } = useRouter().params
  return <View className='kit-page'><Library isAPI={kind === 'api'} compact autoFocus={search === '1'} /></View>
}
