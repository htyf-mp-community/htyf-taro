import { useState, type ComponentType, type PropsWithChildren } from 'react'
import {
  TapGestureHandler, DoubleTapGestureHandler, LongPressGestureHandler, ForcePressGestureHandler,
  HorizontalDragGestureHandler, VerticalDragGestureHandler, PanGestureHandler, ScaleGestureHandler, Text, View
} from '@tarojs/components'
import { Hint } from './shared'
import './index.scss'

const handlers = {
  单击: TapGestureHandler, 双击: DoubleTapGestureHandler, 长按: LongPressGestureHandler,
  用力按压: ForcePressGestureHandler, 水平拖动: HorizontalDragGestureHandler, 垂直拖动: VerticalDragGestureHandler,
  自由拖动: PanGestureHandler, 双指缩放: ScaleGestureHandler
}

// HTYF accepts JS callbacks in addition to the method names in Taro's typings.
type Handler = ComponentType<PropsWithChildren<{ onGestureWorklet: (event: unknown) => void }>>
export function Gestures() {
  const [name, select] = useState('单击')
  const [result, setResult] = useState('')
  const Target = handlers[name] as Handler
  return <>
    <Hint>选择手势，在蓝色区域内操作。压感需要设备提供压力数据。</Hint>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
      {Object.keys(handlers).map(key => <View key={key} style={{ width: '50%', padding: 3 }}
        onClick={() => { setResult(''); select(key) }}>
        <Text className='demo-output' style={{ color: key === name ? '#fff' : '#2757a3', backgroundColor: key === name ? '#2757a3' : '#fff' }}>{key}</Text>
      </View>)}
    </View>
    <Target key={name} onGestureWorklet={event => setResult(JSON.stringify(event).slice(0, 320))}>
      <View style={{ height: 176, backgroundColor: '#ccdeff', justifyContent: 'center', alignItems: 'center', marginTop: 14 }}>
        <Text>在这里{name}</Text>
      </View>
    </Target>
    <Text className='demo-output'>{result || '等待手势'}</Text>
  </>
}
