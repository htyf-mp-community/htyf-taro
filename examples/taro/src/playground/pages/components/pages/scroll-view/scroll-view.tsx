import React from "react";
import Taro from '@tarojs/taro';
import { NestedScrollBody, NestedScrollHeader, Text, View, ScrollView } from "@tarojs/components";
import Header from "../../head/head";
import "./scroll-view.scss";

function NestedExample({ close }: { close: () => void }) {
  const [tab, setTab] = React.useState(0);
  const lists = ['待处理', '已完成'];
  return (
    <View style={{ flex: 1 }}>
      <View className='nested-control' onClick={close}>
        <Text>返回普通滚动示例</Text>
      </View>
      <ScrollView type='nested' scrollY style={{ flex: 1 }}>
        <NestedScrollHeader>
          <View className='nested-banner'>
            <Text className='nested-title'>工作清单</Text>
            <Text className='nested-desc'>上滑收起页头，下拉到列表顶部后展开</Text>
          </View>
        </NestedScrollHeader>
        <NestedScrollBody>
          <View style={{ flex: 1 }}>
            <View className='nested-tabs'>
              {lists.map((name, index) => (
                <View key={name} onClick={() => setTab(index)}
                  className={tab === index ? 'nested-tab nested-active' : 'nested-tab'}>
                  <Text>{name}</Text>
                </View>
              ))}
            </View>
            <View style={{ flex: 1, overflow: 'hidden' }}>
              {lists.map((name, index) => (
                <View key={name} style={{ position: 'absolute', width: '100%', top: 0, bottom: 0,
                  left: index === tab ? 0 : '100%' }}>
                  <ScrollView scrollY associativeContainer='nested-scroll-view' style={{ flex: 1 }}>
                    {Array.from({ length: 36 }, (_, i) => (
                      <View key={i} className='nested-row'><Text>{name}事项 {i + 1}</Text></View>
                    ))}
                  </ScrollView>
                </View>
              ))}
            </View>
          </View>
        </NestedScrollBody>
      </ScrollView>
    </View>
  );
}

export default class PageView extends React.Component {
  state = {
    nested: false,
    list: [1,2,3]
  }
  initNum = 3;
  render() {
    if (this.state.nested) return <NestedExample close={() => this.setState({ nested: false })} />;
    return (
      <ScrollView className='components-page'>
        <View className='components-page__header'>
          <Header title='ScrollView'></Header>
        </View>
        <View className='components-page__body'>
          {Taro.canIUse('scroll-view.type.nested') && (
            <View className='nested-control' onClick={() => this.setState({ nested: true })}>
              <Text>体验嵌套滚动和标签切换</Text>
            </View>
          )}
          <View className='components-page__body-example example scroll-view'>
            <View className='example-header'>Horizontal 横向滚动</View>
            <View className='example-body'>
              <ScrollView
                scrollX
                onScrollToUpper={() => {
                  console.log('onScrollToUpper触发成功');
                }}
                onScrollToLower={() => {
                  Taro.showToast({
                    title: "onScrollToLower触发成功",
                    icon: "success",
                    duration: 1000
                  });
                }}
                className='example-body__scroll-view example-body__scroll-view--H'
              >
                <View className='example-body__scroll-view--H-item demo-text-1'></View>
                <View className='example-body__scroll-view--H-item demo-text-2'></View>
                <View className='example-body__scroll-view--H-item demo-text-3'></View>
              </ScrollView>
            </View>
          </View>

          <View className='components-page__body-example example scroll-view'>
            <View className='example-header'>Vertical 纵向滚动</View>
            <View className='example-body'>
              <ScrollView
                scrollY
                upperThreshold={0}
                onScrollToUpper={() => {
                  Taro.showToast({
                    title: "upperThreshold=0触发成功",
                    icon: "success",
                    duration: 1000
                  });
                }}
                onScrollToLower={() => {
                  Taro.showToast({
                    title: "onScrollToLower触发成功",
                    icon: "success",
                    duration: 1000
                  });
                  const {list} = this.state;
                  list.push(++this.initNum);
                  this.setState({
                    list
                  });
                }}
                scrollWithAnimation
                className='example-body__scroll-view example-body__scroll-view--V'
              >
                {
                  this.state.list.map((item, index) => {
                    return <View key={index} className={`example-body__scroll-view--V-item demo-text-${(index + 1) % 3 || 3}`}>{item}</View>
                  })
                }
              </ScrollView>
            </View>
          </View>
        </View>
      </ScrollView>
    );
  }
}
