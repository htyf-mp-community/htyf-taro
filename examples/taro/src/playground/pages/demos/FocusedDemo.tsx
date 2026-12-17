import { useEffect, type PropsWithChildren } from 'react'
import Taro from '@tarojs/taro'
import { View } from '@tarojs/components'
import { apis, components } from './catalog'
import { Topic } from './Topic.htyf'
import './index.scss'

const nav: Record<string, string> = { nfc: 'NFC', peripheral: '蓝牙外设', beacon: 'iBeacon', live: '直播', discovery: '服务发现' }
const topics = [...apis, ...components].filter(g => g.focus)

export default function FocusedDemo({ focus, children }: PropsWithChildren<{focus: string}>) {
  const group = topics.find(g => g.focus === focus)
  useEffect(() => {
    if (group) void Taro.setNavigationBarTitle({ title: nav[focus] || group.title })
  }, [group, focus])
  return <View className='demo'>
    {group && <Topic id={focus} title={group.title} names={group.names} />}
    {children}
  </View>
}
