import { NativeSlot, Text, View } from '@tarojs/components'

export default function StatusCard ({ code }: { code: string }) {
  return <View style={{ padding: 16, borderRadius: 12, backgroundColor: '#e7f4ef' }}>
    <Text style={{ fontSize: 16, color: '#245341' }}>取件柜已就绪 · {code}</Text>
    <NativeSlot />
  </View>
}
