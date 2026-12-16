import { View, Text, Script } from '@tarojs/components'
import Header from '../../head/head'
import './text.scss'

declare const queue: { title: string, ticket(number: number): string, toggle(): void }

const PageView = () => {
  return (
    <View className='components-page'>
      <View className='components-page__header'>
        <Header title='Text'></Header>
      </View>
      <View className='components-page__body'>
        <View compileMode className='components-page__body-example example'>
          <Script src='./queue.wxs' module='queue' />
          <Text className='example-header'>{queue.title}</Text>
          <View className='ticket-panel' id='ticket-switch' onClick={queue.toggle}>
            <Text id='ticket-code' className='ticket-number'>{queue.ticket(7)}</Text>
            <Text className='ticket-help'>点击卡片放大取件号，再次点击还原</Text>
          </View>
        </View>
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
              <Text>不支持多          空格文字</Text>
            </View>
            <View className='example-body__text'>
              <Text space='ensp'>多          空格文字(ensp)</Text>
            </View>
            <View className='example-body__text'>
              <Text space='nbsp'>多          空格文字(nbsp)</Text>
            </View>
            <View className='example-body__text'>
              <Text>不解码文字&gt;</Text>
            </View>
            <View className='example-body__text'>
              <Text decode>解码文字&gt;</Text>
            </View>
          </View>
        </View>
      </View>
    </View>
  )
}

export default PageView;
