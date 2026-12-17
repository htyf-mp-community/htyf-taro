import Chart from '../../echarts';

export default function Radar() {
  const option = {
    title: {
      left: 'center',
      text: 'Basic Radar Chart'
    },
    legend: {
      top: 30,
      data: ['Allocated Budget', 'Actual Spending']
    },
    radar: {
      center: ['50%', '58%'],
      radius: '53%',
      axisNameGap: 8,
      axisName: { formatter: (name: string) => name.replace(' ', '\n') },
      indicator: [
        { name: 'Sales', max: 6500 },
        { name: 'Administration', max: 16000 },
        { name: 'Information Technology', max: 30000 },
        { name: 'Customer Support', max: 38000 },
        { name: 'Development', max: 52000 },
        { name: 'Marketing', max: 25000 }
      ]
    },
    series: [
      {
        name: 'Budget vs spending',
        type: 'radar',
        data: [
          {
            value: [4200, 3000, 20000, 35000, 50000, 18000],
            name: 'Allocated Budget'
          },
          {
            value: [5000, 14000, 28000, 26000, 42000, 21000],
            name: 'Actual Spending'
          }
        ]
      }
    ]
  };

  return (
    <Chart option={option} />
  );
}
