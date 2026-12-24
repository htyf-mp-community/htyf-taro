import { useState } from 'react'
import {
  View,
  Text,
  CheckboxGroup,
  Checkbox,
  Label,
  Radio,
  RadioGroup
} from '@tarojs/components'

import Header from '../../head/head'

import './label.scss'

const PageLabel = () => {
  const [checked, setChecked] = useState(['中国'])
  return (
    <View className='components-page'>
      <View className='components-page__header'>
        <Header title='Label' />
      </View>
      <View className='components-page__body'>
        <View className='components-page__body-example example'>
          <View className='example-header'>嵌套标签 · 点击文字切换选中状态</View>
          <View className='example-body'>
            <CheckboxGroup onChange={event => setChecked(event.detail.value)}>
              <Label className='example-body__label'>
                <Checkbox value='美国' checked={checked.includes('美国')}>美国</Checkbox>
              </Label>
              <Label className='example-body__label'>
                <Checkbox value='中国' checked={checked.includes('中国')}>
                  中国
                </Checkbox>
              </Label>
            </CheckboxGroup>
          </View>
        </View>
        <View className='components-page__body-example example'>
          <View className='example-header'>外部标签 · 点击城市名选择单选框</View>
          <View className='example-body'>
            <RadioGroup className="example-body__radio-group">
              <Radio value='GuangZhou' id='gz' />
              <Label for='gz'><Text>广州</Text></Label>
              <Radio value='ShenZhen' id='sz' />
              <Label for='sz'><Text>深圳</Text></Label>
            </RadioGroup>
          </View>
        </View>
      </View>
    </View>
  );
}

export default PageLabel;
