import { useEffect, useState, type ReactNode } from 'react'
import Taro from '@tarojs/taro'
import { View, Text, ScrollView, Slot, Button } from "@tarojs/components";
import Header from "../../head/head";
import "./view.scss";

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'status-card': { props: { code: string }, children?: ReactNode }
      'service-card': { props: { label: string }, children?: ReactNode }
    }
  }
}

export default () => {
  const [expanded, setExpanded] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [failure, setFailure] = useState('')
  const supported = Taro.canIUse('onLazyLoadError')
  useEffect(() => {
    if (!supported) return
    const notify = (result: Taro.LazyLoadErrorResult) => {
      if (result.subpackage.includes('catalog')) setFailure(result.errMsg)
    }
    Taro.onLazyLoadError(notify)
    return () => Taro.offLazyLoadError(notify)
  }, [supported])
  return (
    <ScrollView className='components-page'>
      <View className='components-page__header'>
        <Header title='View' />
      </View>
      <View className='components-page__body'>
        {supported && <View className='components-page__body-example example'>
          <Text>异步组件</Text>
          <Button onClick={() => { setFailure(''); setAttempt(n => n + 1) }}>
            {attempt ? '重新加载取件卡' : '加载取件卡'}
          </Button>
          {!!failure && <Text>最近一次加载通知 · {failure}</Text>}
          {attempt > 0 && <View key={attempt}>
            <status-card props={{ code: 'A07' }}>
              <Text>请到一楼服务台取件</Text>
            </status-card>
          </View>}
        </View>}
        {Taro.canIUse('native-slot') && <View className='components-page__body-example example'>
          <service-card props={{ label: '默认插槽与具名插槽' }}>
            <Slot name='action'>
              <Button onClick={() => setExpanded(value => !value)}>{expanded ? '收起说明' : '查看说明'}</Button>
            </Slot>
            <Text style={{ color: '#395b52', marginBottom: 16 }}>
              {expanded ? '按钮写在最前面，但组件把 action 插槽放在正文下方。' : '这段正文来自默认插槽。'}
            </Text>
            <Slot name='heading' style={{ marginTop: 12, marginBottom: 12 }}>
              <Text style={{ fontSize: 21, fontWeight: 'bold', color: '#173d35' }}>服务卡片</Text>
            </Slot>
          </service-card>
        </View>}
        <View className='components-page__body-example example'>
          <View className='example-header'>
            flex-direction: row 横向布局
          </View>
          <View className='example-body'>
            <View className='example-body__list'>
              <View className='example-body__list-item demo-text-1'>
                <Text className='example-body__list-item-txt'>A</Text>
              </View>
              <View className='example-body__list-item demo-text-2'>
                <Text className='example-body__list-item-txt'>B</Text>
              </View>
              <View className='example-body__list-item demo-text-3'>
                <Text className='example-body__list-item-txt'>C</Text>
              </View>
            </View>
          </View>
        </View>
        <View className='components-page__body-example example'>
          <View className='example-header'>
            flex-direction: column 纵向布局
          </View>
          <View className='example-body'>
            <View className='example-body__list example-body__list--vertical'>
              <View className='example-body__list-item demo-text-1'>
                <Text className='example-body__list-item-txt'>A</Text>
              </View>
              <View className='example-body__list-item demo-text-2'>
                <Text className='example-body__list-item-txt'>B</Text>
              </View>
              <View className='example-body__list-item demo-text-3'>
                <Text className='example-body__list-item-txt'>C</Text>
              </View>
            </View>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}
