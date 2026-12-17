import { useState } from 'react'
import Taro, { useLoad, useReady, usePullDownRefresh, useResize, useRouter } from '@tarojs/taro'
import { Text, View } from '@tarojs/components'
import { apis, components, extensions, limitations } from './catalog'
import { record } from './history'
import { Binary, Events, Navigation, Nodes, Storage, System } from './basic'
import { Bluetooth, Clipboard, Device, MapDemo } from './devices'
import { Files, Http, Socket } from './network'
import { AudioDemo, Background, Media, RecordDemo } from './media'
import { Reserved, Services, WechatViews } from './services'
import { CanvasDemo, EditorDemo, Layout, Lists, Sheet, Web } from './views'
import { Gestures } from './gestures.htyf'
import { PlatformLab } from './platform/Lab.htyf'
import { externalExamples } from './platforms'
import { DisabledMethods } from './Unavailable.htyf'
import { Topic } from './Topic.htyf'
import './index.scss'

const panels = {
  system: System, events: Events, navigation: Navigation, nodes: Nodes, storage: Storage, binary: Binary,
  device: Device, clipboard: Clipboard, map: MapDemo, ble: Bluetooth,
  files: Files, http: Http, socket: Socket, audio: AudioDemo, record: RecordDemo,
  background: Background, media: Media, services: Services, wechatViews: WechatViews,
  wechatContent: Reserved, wechatPay: Reserved, wechatOpen: Reserved,
  canvas: CanvasDemo, editor: EditorDemo, layout: Layout, lists: Lists, sheet: Sheet, web: Web, gestures: Gestures
}

export default function Example() {
  const { panel: id, external, target } = useRouter().params
  const groups = [...components, ...apis, ...extensions].filter(item => item.panel === id)
  const Panel = panels[id as keyof typeof panels]
  const [, refresh] = useState(0)
  function changed(name: string) {
    record(name)
    refresh(n => n + 1)
  }
  useLoad(() => changed('useLoad'))
  useReady(() => {
    // The map must be mounted manually before its controls become available.
    if (!target || id === 'map') return
    // Only move when the exact action is off screen. Never trigger it automatically.
    Taro.createSelectorQuery().select('#demo-target').boundingClientRect().exec(([rect]) => {
      if (!rect || typeof rect !== 'object' || !('bottom' in rect)) return
      if (Number(rect.bottom) > Taro.getWindowInfo().windowHeight - 90) {
        void Taro.pageScrollTo({ selector: '#demo-target', offsetTop: -36, duration: 220 }).catch(() => {})
      }
    })
  })
  useResize(() => changed('useResize'))
  usePullDownRefresh(() => {
    changed('usePullDownRefresh')
    void Taro.stopPullDownRefresh()
  })
  if (external && Object.prototype.hasOwnProperty.call(externalExamples, external)) return <PlatformLab key={external} name={external} />
  if (!id || !groups.length || !Panel) return <Text>找不到示例</Text>
  const names = groups.flatMap(item => item.names)
  const componentOnly = components.includes(groups[0]) && groups.length === 1
  return <View className='demo'>
    <Topic id={id} title={groups[0].title} names={names} component={componentOnly} />
    <Panel names={names} />
    {names.filter(name => limitations[name]).map(name => <DisabledMethods key={name} factory={name} />)}
  </View>
}
