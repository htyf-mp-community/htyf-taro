import { useState } from 'react'
import { View, Text } from '@tarojs/components'
import './tree.htyf.scss'

interface JSONTreeProps { data: unknown; columns?: boolean; [key: string]: unknown }

function JsonNode({ name, value, parents = [], columns }: { name: string; value: unknown; parents?: unknown[]; columns?: boolean }) {
  const [expanded, setExpanded] = useState(false)
  const hidden = /password|secret|token|sessionKey|signature|encryptedData|openid/i.test(name)
  const object = !hidden && value !== null && typeof value === 'object'
  const circular = object && parents.includes(value)
  const entries = object && !circular ? Object.entries(value) : []
  const canOpen = entries.length > 0
  const display = hidden ? '••••••' : circular ? '[循环引用]' : object
    ? (Array.isArray(value) ? '数组' : '对象') + ' · ' + entries.length + ' 项' : String(value)
  return <View className='json-field'>
    {columns ? <View className='json-row' onClick={canOpen ? () => setExpanded(!expanded) : undefined}>
      <Text className='json-key' selectable={!canOpen}>{name}</Text>
      <Text className='json-data' selectable={!canOpen} style={canOpen ? {color: '#2b51c2'} : {}}>
        {display}{canOpen && (expanded ? '  ▴' : '  ▾')}
      </Text>
    </View> : <Text className='json-line' selectable={!canOpen}
      style={canOpen ? {color: '#294fb3', fontWeight: '600'} : {}}
      onClick={canOpen ? () => setExpanded(!expanded) : undefined}>
      {canOpen ? (expanded ? '▾ ' : '▸ ') : ''}{name}: {object && !circular ? (Array.isArray(value) ? 'Array' : 'Object') + ' (' + entries.length + ')' : display}
    </Text>}
    {expanded && <View style={parents.length < 5 ? {paddingLeft: 12} : {}}>
      {entries.map(([key, item]) => <JsonNode key={key} name={key} value={item} columns={columns} parents={[...parents, value]} />)}
    </View>}
  </View>
}

export default function JSONTree({ data, columns }: JSONTreeProps) {
  if (data == null) return null
  const fields = typeof data === 'object' ? Object.entries(data) : [['value', data] as const]
  if (!fields.length) return null
  return <View className='json-panel'>
    {fields.map(([key, value]) => <JsonNode key={key} name={key} value={value} columns={columns} parents={typeof data === 'object' ? [data] : []} />)}
  </View>
}
