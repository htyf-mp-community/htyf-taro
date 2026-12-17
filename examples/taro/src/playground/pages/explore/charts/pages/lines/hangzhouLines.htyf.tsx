import { View, Button } from '@tarojs/components'
import { loadWeb } from '../../../../utils/index'
import Chart from '../../echarts'
import '../style.scss'

// BMap needs a DOM. The native view uses a local sketch of two walks around West Lake.
const walks = [
  { name: '白堤', data: [[120.134, 30.253], [120.137, 30.254], [120.142, 30.256], [120.149, 30.259]] },
  { name: '湖滨', data: [[120.149, 30.259], [120.154, 30.258], [120.158, 30.256], [120.159, 30.251], [120.158, 30.247]] }
]
const option = {
  legend: { top: 6 },
  grid: { left: 62, right: 46, top: 58, bottom: 34 },
  xAxis: { type: 'value', name: '经度', scale: true, splitNumber: 3 },
  yAxis: { type: 'value', name: '纬度', scale: true },
  series: walks.map(walk => ({ ...walk, type: 'line', lineStyle: { width: 3 }, symbolSize: 7 }))
}

export default function HangzhouLines() {
  return <View>
    <View className='header'>杭州西湖步行路线 · 离线示意，不能用于导航</View>
    <Chart option={option} />
    <Button onClick={() => loadWeb({ url: 'https://echarts.apache.org/examples/zh/editor.html?c=lines-bmap', title: '杭州轨迹图' })}>打开百度地图 Web 示例</Button>
  </View>
}
