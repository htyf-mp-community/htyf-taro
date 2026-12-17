import { View, Text, Script } from '@tarojs/components'

declare const queue: { title: string, ticket(number: number): string, toggle(): void }

export default function Ticket() {
  return (
    <View compileMode className='components-page__body-example example'>
      <Script src='./queue.wxs' module='queue' />
      <Text className='example-header'>{queue.title}</Text>
      <View className='ticket-panel' id='ticket-switch' onClick={queue.toggle}>
        <Text id='ticket-code' className='ticket-number'>{queue.ticket(7)}</Text>
        <Text className='ticket-help'>点击卡片放大取件号，再次点击还原</Text>
      </View>
    </View>
  )
}
