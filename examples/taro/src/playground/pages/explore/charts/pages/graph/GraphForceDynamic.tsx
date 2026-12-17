import { View } from '@tarojs/components';
import Chart from '../../echarts';
import '../style.scss';

function init(myChart) {
  const edges: any = [];
  const data: any = [
    {
      fixed: true,
      x: myChart.getWidth() / 2,
      y: myChart.getHeight() / 2,
      symbolSize: 20,
      id: '-1'
    }
  ];

  const option = {
    series: [
      {
        type: 'graph',
        layout: 'force',
        animation: false,
        data: data,
        force: {
          repulsion: 100,
          edgeLength: 5
        },
        edges: edges
      }
    ]
  };
  const inter = setInterval(function() {
    data.push({
      id: data.length + ''
    });
    var source = Math.round((data.length - 1) * Math.random());
    var target = Math.round((data.length - 1) * Math.random());
    if (source !== target) {
      edges.push({
        source: source,
        target: target
      });
    }
    myChart.setOption({
      series: [
        {
          roam: true,
          data: data,
          edges: edges
        }
      ]
    });
  }, 200);
  myChart.setOption(option);
  return () => clearInterval(inter);
}

export default function GraphForceDynamic() {
  return <View>
    <View className="header">动态增加图节点</View>
    <View className="body">
      <Chart width={320} height={320} onSVGInit={init} onSkiaInit={init} />
    </View>
  </View>;
}
