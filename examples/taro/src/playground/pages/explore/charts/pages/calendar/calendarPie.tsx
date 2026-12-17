import * as echarts from 'echarts/core';
import { setNavigationBarTitle } from '@tarojs/taro';
import { useEffect } from 'react';
import { useWindowDimensions } from '../../../../../platform/screen';
import Chart from '../../echarts';
import '../style.scss';
/**
 * https://echarts.apache.org/examples/zh/editor.html?c=calendar-pie
 */
export default function ClendarPie() {
  useEffect(() => {
    setNavigationBarTitle({
      title: '日历饼图'
    });
  }, []);
  const { width } = useWindowDimensions();
  // February 2017 spans five rows. Leave room for weekday labels and the legend.
  const cell = Math.min(48, Math.floor((width - 12) / 7));
  const cellSize = [cell, cell];
  const pieRadius = Math.floor(cell / 3);

  type DataItem = [string, number];

  function getVirtulData() {
    let date = +echarts.number.parseDate('2017-02-01');
    let end = +echarts.number.parseDate('2017-03-01');
    let dayTime = 3600 * 24 * 1000;
    let data: DataItem[] = [];
    for (let time = date; time < end; time += dayTime) {
      data.push([
        echarts.format.formatTime('yyyy-MM-dd', time),
        Math.floor(Math.random() * 10000)
      ]);
    }
    return data;
  }
  const scatterData = getVirtulData();
  const pieSeries = scatterData.map(function(item, index) {
    return {
      type: 'pie',
      id: 'pie-' + index,
      center: item[0],
      radius: pieRadius,
      coordinateSystem: 'calendar',
      label: {
        formatter: '{c}',
        fontSize: 9,
        position: 'inside'
      },
      data: [
        { name: 'Work', value: Math.round(Math.random() * 24) },
        { name: 'Entertainment', value: Math.round(Math.random() * 24) },
        { name: 'Sleep', value: Math.round(Math.random() * 24) }
      ]
    };
  });
  const option = {
    tooltip: {},
    legend: {
      data: ['Work', 'Entertainment', 'Sleep'],
      bottom: 4
    },
    calendar: {
      top: 'middle',
      left: 'center',
      orient: 'vertical',
      cellSize: cellSize,
      yearLabel: {
        show: false,
        fontSize: 30
      },
      dayLabel: {
        margin: 10,
        firstDay: 1,
        nameMap: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
      },
      monthLabel: {
        show: false
      },
      range: ['2017-02']
    },
    series: [
      {
        id: 'label',
        type: 'scatter',
        coordinateSystem: 'calendar',
        symbolSize: 0,
        label: {
          show: true,
          formatter: function(params) {
            return echarts.time.format(params.value[0], '{dd}', false);
          },
          offset: [-cell / 2 + 8, -cell / 2 + 6],
          fontSize: 10
        },
        data: scatterData
      },
      ...pieSeries
    ]
  };

  return <Chart option={option} height={cell * 5 + 80} />;
}
