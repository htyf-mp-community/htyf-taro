import { Text, View } from '@tarojs/components'

export default function LoadingCard () {
  return <View style={{ padding: 16, borderRadius: 12, backgroundColor: '#edf0f4' }}>
    <Text style={{ fontSize: 16, color: '#526074' }}>取件信息待加载</Text>
  </View>
}
