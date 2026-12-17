import { View } from '@tarojs/components'
import Chart from '../../echarts'
import '../style.scss'

const axis = { type: 'value', show: false, min: -110, max: 110 }
const option = {
  animation: false,
  backgroundColor: '#101936',
  xAxis: axis,
  yAxis: { ...axis },
  grid: { top: 8, bottom: 8, width: '78%', left: 'center' },
  series: ['#7edfee', '#b6b4ff', '#f7b8ab'].map((color, arm) => ({
    type: 'scatter',
    silent: true,
    symbolSize: 4,
    itemStyle: { color },
    data: Array.from({ length: 120 }, (_, i) => {
      const angle = arm * 2 * Math.PI / 3 + i / 17
      const radius = i * 0.82 + 8 * Math.sin(i * 13)
      return [radius * Math.cos(angle), radius * Math.sin(angle)]
    })
  }))
}

export default function ScatterNebula() {
  return <View>
    <View className='header'>星云散点图 · 三组螺旋模拟数据</View>
    <Chart option={option} />
  </View>
}
