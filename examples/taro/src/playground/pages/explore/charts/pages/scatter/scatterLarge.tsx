import { View } from '@tarojs/components'
import Chart from '../../echarts'
import '../style.scss'

// Keep the two native renderers on the same fixed sample and bound SVG node count.
const data = Array.from({ length: 600 }, (_, i) => {
  const x = i / 6
  return [x, x * 0.65 + 14 * Math.sin(i * 17) + 10 * Math.cos(i * 3.4)]
})
const option = {
  animation: false,
  xAxis: { type: 'value' },
  yAxis: { type: 'value' },
  series: [{ type: 'scatter', silent: true, symbolSize: 4, data, itemStyle: { color: '#138b94' } }]
}

export default function ScatterLarge() {
  return <View>
    <View className='header'>{'密集散点图 · ' + data.length + ' 个模拟样本'}</View>
    <Chart option={option} />
  </View>
}
