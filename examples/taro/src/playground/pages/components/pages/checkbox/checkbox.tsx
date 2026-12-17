import { useState } from 'react'
import { View, Checkbox, Label, CheckboxGroup } from '@tarojs/components'
import Header from '../../head/head'
import './checkbox.scss'

const countries = ['美国', '中国', '巴西', '日本', '英国', '法国']

const Index = () => {
  const [selected, setSelected] = useState(['中国', '法国'])

  return (
    <View className='components-page'>
      <View className='components-page__header'>
        <Header title='Checkbox'></Header>
      </View>
      <View className='components-page__body'>
        <View className='components-page__body-example example'>
          <View className='example-header'>
            默认样式
          </View>
          <View className='example-body simple-box'>
            <Checkbox value='选中' checked>
              选中
            </Checkbox>
            <Checkbox style='margin-left: 20px' value='未选中'>
              未选中
            </Checkbox>
          </View>
        </View>
        <View className='components-page__body-example example'>
          <View className='example-header'>
            推荐展示样式
          </View>
          <View className='example-body'>
            <View className='select-box'>
              当前选择: {selected.join(',')}
            </View>
            <View>
              <View className='checkbox-list'>
                <CheckboxGroup name='checkbox' onChange={e => setSelected(e.detail.value)}>
                  {countries.map(country => {
                    return (
                      <Label
                        className='checkbox-list__label'
                        key={country}
                      >
                        <Checkbox
                          className='checkbox-list__checkbox'
                          value={country}
                          checked={selected.includes(country)}
                        >
                          {country}
                        </Checkbox>
                      </Label>
                    )
                  })}
                </CheckboxGroup>
              </View>
            </View>
          </View>
        </View>
      </View>
    </View>
  );
}

export default Index;
