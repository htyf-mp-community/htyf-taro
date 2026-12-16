import { useState } from 'react'
import Taro from '@tarojs/taro'
import { Button, OpenContainer, PageContainer, PageContainerProps, ShareElement, Text, View } from '@tarojs/components'
import Header from '../../head/head'
import './page-container.scss'

const positions = ['top', 'bottom', 'center', 'right'] as const
const names = ['上方', '下方', '中央', '右侧']

export default function PageView () {
  const [show, setShow] = useState(false)
  const [position, setPosition] = useState<keyof PageContainerProps.Position>('bottom')
  const [shared, setShared] = useState(false)
  const supported = Taro.canIUse('share-element')
  const open = (side: typeof positions[number], animate = false) => {
    setShared(animate)
    setPosition(side)
    setShow(true)
  }
  return <>
    <View className='components-page__header'>
      <Header title='Page Container' />
    </View>
    <View className='components-page__body'>
      {Taro.canIUse('open-container') && <OpenContainer className='service-card'
        transitionType='fadeThrough' transitionDuration={450}
        closedColor='#f9e6d3' closedElevation={5} closeBorderRadius={18}
        middleColor='#ffd490' openColor='#fff' openElevation={0} openBorderRadius={0}
        onClick={() => Taro.navigateTo({ url: '../scroll-view/scroll-view?from=card' })}>
        <Text className='service-title'>卡片展开转场</Text>
        <Text className='service-description'>打开滚动视图示例，返回时收起卡片</Text>
      </OpenContainer>}
      {supported && <View className='service-row' onClick={() => open('center', true)}>
        <ShareElement mapkey='service' className='service-small' transform={shared} duration={480} transitionOnGesture>
          <Text className='service-symbol'>云</Text>
        </ShareElement>
        <View>
          <Text className='service-title'>共享元素转场</Text>
          <Text className='service-description'>打开详情，再下滑返回</Text>
        </View>
      </View>}
      {positions.map((side, index) => (
        <Button key={side} className='btn' type='primary' onClick={() => open(side)}>
          {names[index]}弹出
        </Button>
      ))}
    </View>
    <PageContainer show={show} position={position} closeOnSlideDown duration={shared ? 480 : 300}
      onAfterLeave={() => setShow(false)} onClickOverlay={() => setShow(false)}>
      {shared ? <View className='service-page'>
        <ShareElement mapkey='service' className='service-large' transform duration={480} transitionOnGesture>
          <Text className='service-large-symbol'>云</Text>
        </ShareElement>
        <Text className='service-title'>服务详情</Text>
        <Text className='service-description'>下滑或点击按钮，图标会回到列表中的位置。</Text>
        <Button className='btn' type='primary' onClick={() => Taro.navigateBack()}>返回列表</Button>
      </View> : <View className='container'>
        <Button className='btn' type='warn' onClick={() => setShow(false)}>关闭</Button>
      </View>}
    </PageContainer>
  </>
}
