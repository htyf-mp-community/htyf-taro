import { useState } from "react";
import { View, Radio, Label, RadioGroup } from "@tarojs/components";
import Header from "../../head/head";
import "./radio.scss";

const countries = ['美国', '中国', '巴西', '日本', '英国', '法国']

const Index = () => {
  const [selected, setSelected] = useState('中国')

  return (
    <View className="components-page">
      <View className="components-page__header">
        <Header title="Radio" />
      </View>
      <View className="components-page__body">
        <View className="components-page__body-example example">
          <View className="example-header">默认样式</View>
          <View className="example-body" style={{ flexDirection: 'row', backgroundColor: '#fff', padding: 10 }}>
            <Radio value="选中" checked>
              选中
            </Radio>
            <Radio value="未选中">
              未选中
            </Radio>
          </View>
        </View>
        <View className="components-page__body-example example">
          <View className="example-header">推荐展示样式</View>
          <View className="example-body">
            <View className="example-body__select-box">
              选中的值是: {selected}
            </View>
            <View className="example-body__radios">
              <RadioGroup onChange={e => setSelected(e.detail.value)}>
                {countries.map(country => {
                  return (
                    <Label className="example-body__radios-item" key={country}>
                      <Radio
                        value={country}
                        checked={country === selected}
                      >
                        {country}
                      </Radio>
                    </Label>
                  );
                })}
              </RadioGroup>
            </View>
          </View>
        </View>
      </View>
    </View>
  );
}

export default Index;
