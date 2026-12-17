import { useState } from 'react'
import { View, Text, Button, Slider } from '@tarojs/components'

import Header from '../../head/head'

const PageSlider = () => {
  const [values, setValues] = useState([50, 50, 100, 50, 0])
  const update = (index: number, value: number) => {
    setValues(previous => previous.map((item, i) => i === index ? value : item))
  }
  const binding = (index: number) => {
    const change = (event: { detail: { value: number } }) => update(index, event.detail.value)
    return { value: values[index], onChange: change, onChanging: change }
  }

  return (
    <View className='components-page'>
      <View className='components-page__header'>
        <Header title='Slider'></Header>
      </View>
      <View className='components-page__body' style={{ paddingLeft: 16, paddingRight: 16 }}>

        <View className='components-page__body-example example'>
          <View className='example-header'>步长为 10</View>
          <View className='example-body'>
            <Slider step={10} {...binding(0)}></Slider>
          </View>
        </View>

        <View className='components-page__body-example example'>
          <View className='example-header'>显示当前值</View>
          <View className='example-body'>
            <Slider step={1} {...binding(1)} showValue></Slider>
          </View>
        </View>

        <View className='components-page__body-example example'>
          <View className='example-header'>最小值 50，最大值 200</View>
          <View className='example-body'>
            <Slider step={1} {...binding(2)} showValue min={50} max={200}></Slider>
          </View>
        </View>

        <View className='components-page__body-example example'>
          <View className='example-header'>自定义颜色</View>
          <View className='example-body'>
            <Slider step={1} {...binding(3)} activeColor='#6190E8' backgroundColor='red' blockColor='#333' blockSize={20}></Slider>
          </View>
        </View>

        <View className='components-page__body-example example'>
          <View className='example-header'><Text>数据绑定 · {values[4]}</Text></View>
          <View className='example-body'>
            <Slider step={1} {...binding(4)} showValue min={0} max={100}></Slider>
            <Button type='primary' onClick={() => update(4, 100)}>设为 100</Button>
          </View>
        </View>
      </View>
    </View>
  );
}

export default PageSlider;
