import { View, Text } from '@tarojs/components'
import { Backdrop, Glyph, Orbit, type SymbolName } from './Artwork.htyf'
import './design.scss'

export const colors = [
  ['#3257d4', '#eaf0ff'], ['#067967', '#ddf7f0'], ['#ad4f15', '#fff0e0'],
  ['#7543bb', '#f1eaff'], ['#af3958', '#ffebf0'], ['#136e94', '#e2f5ff']
]

export function Badge({ icon, tone = 0 }: { icon: SymbolName, tone?: number }) {
  const [color, backgroundColor] = colors[tone % colors.length]
  return <View className='kit-badge' style={{ backgroundColor }}><Glyph name={icon} color={color} /></View>
}

export function Hero({ title, subtitle, symbol, eyebrow = '红糖云服   /   TARO' }: {
  title: string, subtitle: string, symbol: SymbolName, eyebrow?: string
}) {
  return <View className='kit-hero'>
    <View className='kit-sky'><Backdrop /></View>
    <View className='kit-art'><Orbit symbol={symbol} /></View>
    <View className='kit-eyebrow'><View className='kit-dot' /><Text className='kit-brand'>{eyebrow}</Text></View>
    <Text className='kit-heading'>{title}</Text>
    <Text className='kit-caption'>{subtitle}</Text>
  </View>
}

export function Section({ title, note }: { title: string, note?: string }) {
  return <View className='kit-section'>
    <Text className='kit-title'>{title}</Text>
    {!!note && <Text className='kit-note'>{note}</Text>}
  </View>
}

export function MenuRow({ title, subtitle, icon, tone, onClick, last }: {
  title: string, subtitle: string, icon: SymbolName, tone: number, onClick: () => void, last?: boolean
}) {
  return <View className='kit-row' hoverStyle={{ backgroundColor: '#f3f7ff' }} onClick={onClick}>
    <Badge icon={icon} tone={tone} />
    <View className='kit-copy' style={last ? {borderBottomWidth: 0} : {}}>
      <View style={{flex: 1}}>
        <Text className='kit-name'>{title}</Text>
        <Text className='kit-detail'>{subtitle}</Text>
      </View>
      <Glyph name='next' size={15} color='#8591ae' />
    </View>
  </View>
}
