import { useState } from 'react'
import { Text, View } from '@tarojs/components'
import { objectMethods } from './catalog'
import { Badge } from './design'
import { Glyph, type SymbolName } from './Artwork.htyf'
import './index.scss'

const tones: Partial<Record<SymbolName, number>> = { files: 3, media: 4, network: 1, nfc: 1, pin: 2, device: 5, lock: 2 }
const icons: Record<string, SymbolName> = {
  ble: 'bluetooth', peripheral: 'bluetooth', beacon: 'bluetooth', nfc: 'nfc', wifi: 'network',
  files: 'files', storage: 'files', map: 'pin', device: 'device', system: 'device',
  audio: 'media', background: 'media', media: 'media', record: 'media', live: 'media',
  voip: 'media', streams: 'media', video: 'cut', http: 'network', socket: 'network', discovery: 'network',
  navigation: 'path', events: 'cycle', clipboard: 'files', layout: 'style', canvas: 'style', editor: 'style'
}

export function Topic({ id, title, names, component = false }: {
  id: string, title: string, names: string[], component?: boolean
}) {
  const [expanded, show] = useState(false)
  const methods = names.flatMap(name => objectMethods[name] || [])
  const icon = icons[id] || (component ? 'component' : id.startsWith('wechat') ? 'lock' : 'api')
  const tone = tones[icon] ?? 0
  const types = Array.from(new Set(methods.map(method => method.split('.')[0])))
  return <View className='demo-topic'>
    <View className='demo-row' onClick={() => show(!expanded)}>
      <Badge icon={icon} tone={tone} />
      <View style={{flex: 1, marginLeft: 12, marginRight: 8}}>
        <Text className='demo-topic-name'>{title}</Text>
        <Text className='demo-head-meta'>{names.length} 个{component ? '组件' : '接口'}{methods.length ? '  ·  ' + methods.length + ' 个方法' : ''}{id.startsWith('wechat') ? '  ·  宿主预留' : ''}</Text>
      </View>
      <View className='topic-toggle'>
        <Text className='topic-toggle-text'>{expanded ? '收起' : '清单'}</Text>
        <Glyph name={expanded ? 'up' : 'down'} size={13} color='#3551a7' />
      </View>
    </View>
    {expanded && <View className='topic-body'>
      <Text className='topic-kind'>{component ? '组件' : '接口'}</Text>
      <Text selectable className='topic-content'>{names.join('   ·   ')}</Text>
      {types.map(type => <View key={type}>
        <Text className='topic-kind'>{type}</Text>
        <Text selectable className='topic-content'>{methods.filter(name => name.startsWith(type + '.')).map(name => name.slice(type.length + 1)).join('   ·   ')}</Text>
      </View>)}
    </View>}
  </View>
}
