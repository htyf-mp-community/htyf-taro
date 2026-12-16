import { NativeSlot, View, Text } from '@tarojs/components'

export default function SlotCard ({ label }: { label: string }) {
  return <View style={{ padding: 18, backgroundColor: '#e6f2ec', borderRadius: 16 }}>
    <Text style={{ color: '#356658', fontSize: 14 }}>{label}</Text>
    <NativeSlot name='heading' />
    <NativeSlot />
    <NativeSlot name='action' />
  </View>
}
