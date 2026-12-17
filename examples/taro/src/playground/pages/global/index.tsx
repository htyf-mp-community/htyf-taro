import Taro from '@tarojs/taro'
import { View, Text } from '@tarojs/components'
import { DeviceShortcuts } from '../demos/DeviceShortcuts.htyf'
import { Hero, Section, Badge, MenuRow } from '../demos/design'
import { Glyph } from '../demos/Artwork.htyf'
import { components, apis } from '../demos/catalog'
import { externalExamples } from '../demos/platforms'
import TabEvents from '../demos/TabEvents'
import '../demos/design.scss'

const guides = [
  ['Taro Hooks', '查看页面事件与路由参数', 'hook', 'hooks/page'],
  ['生命周期', '观察页面进入、隐藏与卸载', 'cycle', 'lifecycle/page'],
  ['路由', '打开新页面，查看当前页面栈', 'path', 'router/index'],
  ['尺寸', '对照不同布局单位的显示效果', 'style', 'styles/size'],
  ['跨平台', '查看当前平台使用的样式', 'device', 'styles/platform']
] as const
const featured = [
  ['component', '组件示例', components.flatMap(g => g.names).length + ' 个组件'],
  ['api', '接口示例', apis.flatMap(g => g.names).length + Object.keys(externalExamples).length + ' 个接口与 Hooks']
] as const

export default function Home() {
  return <View className='kit-page'>
    <TabEvents />
    <Hero title='Taro Playground' symbol='api' eyebrow='红糖云服   /   开发者示例' subtitle='微信小程序与 Taro 能力示例' />
    <View className='kit-find' hoverStyle={{ backgroundColor: '#f6faff' }}
      onClick={() => Taro.navigateTo({ url: '/playground/pages/demos/index?kind=api&search=1' })}>
      <Glyph name='search' color='#3155ba' size={19} />
      <Text className='kit-find-text'>搜索接口或方法，如 wx.request</Text>
      <Glyph name='arrow' color='#566c94' size={16} />
    </View>
    <View className='kit-grid'>
      {featured.map(([kind, title, caption], i) => <View className='kit-shortcut' key={kind}
        hoverStyle={{backgroundColor:'#ebf1ff'}}
        onClick={() => Taro.switchTab({ url: '/playground/pages/' + (kind === 'api' ? 'apis' : 'components') + '/index' })}>
        <View className='kit-between'>
          <Badge icon={kind} tone={i} />
          <Glyph name='arrow' size={17} color={i ? '#198577' : '#4663b6'} />
        </View>
        <Text className='kit-shortcut-title'>{title}</Text>
        <Text className='kit-detail'>{caption}</Text>
      </View>)}
    </View>
    <Section title='常用功能' note='设备与媒体' />
    <DeviceShortcuts />
    <Section title='全局能力' note='页面与布局' />
    <View className='kit-card'>
      {guides.map(([title, subtitle, icon, path], i) => <MenuRow key={title}
        title={title} subtitle={subtitle} icon={icon} tone={[3, 1, 2, 0, 5][i]} last={i === guides.length - 1}
        onClick={() => Taro.navigateTo({ url: '/playground/pages/global/pages/' + path })} />)}
    </View>
    <Section title='可视化' />
    <View className='kit-card'>
      <MenuRow title='ECharts 图表' subtitle={process.env.TARO_ENV === 'weapp' ? '微信 Canvas 2D 图表' : process.env.TARO_ENV === 'h5' ? '对照 SVG 与 Canvas 的绘制效果' : '对照 SVG 与 Skia 的绘制效果'} icon='chart' tone={4} last
        onClick={() => Taro.navigateTo({url: '/playground/pages/explore/charts/entry'})} />
    </View>
  </View>
}
