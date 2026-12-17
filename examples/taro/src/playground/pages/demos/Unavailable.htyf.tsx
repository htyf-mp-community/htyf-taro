import { Button, Text, View } from '@tarojs/components'
import { limitations } from './catalog'
import './index.scss'

export function Unavailable({ title, reason, labels }: { title: string, reason: string, labels: string[] }) {
  return <View className='demo-offline'>
    <Text className='demo-offline-title'>{title} · 暂不可用</Text>
    <Text className='demo-offline-note'>{reason}</Text>
    {labels.map(label => <Button key={label} disabled className='demo-muted'>{label}</Button>)}
  </View>
}

export function DisabledMethods({ factory }: { factory: string }) {
  const item = limitations[factory]
  if (!item) return null
  const type = item.methods[0].split('.')[0]
  return <Unavailable title={type} reason={item.reason} labels={item.methods.map(name => name.split('.')[1])} />
}
