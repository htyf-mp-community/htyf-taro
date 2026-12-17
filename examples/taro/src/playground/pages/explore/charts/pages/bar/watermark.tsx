import { View } from '@tarojs/components'
import Chart from '../../echarts'
import '../style.scss'

const option = {
  graphic: {
    type: 'text', silent: true, left: 'center', top: 'center', rotation: Math.PI / 7, z: 10,
    style: { text: 'HTYF DEMO', fill: 'rgba(24,53,88,0.22)', fontSize: 34, fontWeight: 'bold' }
  },
  grid: { top: 42, bottom: 36, left: 48, right: 20 },
  xAxis: { type: 'category', data: ['周一', '周二', '周三', '周四', '周五', '周六', '周日'] },
  yAxis: { type: 'value', name: '下载量' },
  series: [{ type: 'bar', data: [125, 183, 156, 207, 280, 246, 193], itemStyle: { color: '#3198b1' } }]
}

export default function Watermark() {
  return <View>
    <View className='header'>下载量示例 · 图形图层叠加文字水印</View>
    <Chart option={option} />
  </View>
}
