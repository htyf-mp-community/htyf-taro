import { View, Text } from '@tarojs/components'
import Header from '../../head/head'
import './text.scss'

import Ticket from './Ticket'

const PageView = () => {
  return (
    <View className='components-page'>
      <View className='components-page__header'>
        <Header title='Text'></Header>
      </View>
      <View className='components-page__body'>
        <Ticket />
        <View className='components-page__body-example example'>
          <View className='example-header'>
            H5、小程序通用
          </View>
          <View className='example-body'>
            <View className='example-body__text'>
              <Text selectable>可选择的文字</Text>
            </View>
            <View className='example-body__text'>
              不可选择的文字
            </View>
          </View>
        </View>
        <View className='components-page__body-example example'>
          <View className='example-header'>
            仅工作在小程序
          </View>
          <View className='example-body'>
            <View className='example-body__text'>
              <Text>{'默认空格 · A   B'}</Text>
            </View>
            <View className='example-body__text'>
              <Text space='ensp'>{'半角空格 · A   B'}</Text>
            </View>
            <View className='example-body__text'>
              <Text space='emsp'>{'全角空格 · A   B'}</Text>
            </View>
            <View className='example-body__text'>
              <Text space='nbsp'>{'不换行空格 · A   B'}</Text>
            </View>
            <View className='example-body__text'>
              <Text>{'原始文本 · 3 &gt; 2 &amp; 1 &lt; 2'}</Text>
            </View>
            <View className='example-body__text'>
              <Text decode>{'实体解码 · 3 &gt; 2 &amp; 1 &lt; 2'}</Text>
            </View>
          </View>
        </View>
      </View>
    </View>
  )
}

export default PageView;
