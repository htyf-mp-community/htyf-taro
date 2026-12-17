import Taro from '@tarojs/taro'
import { View, Button } from '@tarojs/components'
import { randomColor } from '../../../../utils/index'
import { useDemoRefresh } from '../useDemoRefresh'
import './index.scss'

/**
 * 界面-背景（下拉刷新时的 loading 样式）
 * @returns 
 */
const Index = () => {
  const { start } = useDemoRefresh()
  return (
    <View className='api-page'>
      <Button
        className='btn'
        type='primary'
        onClick={() => {
          Taro.setBackgroundTextStyle({
            textStyle: 'dark', // 下拉时，loading 文本的样式（仅iOS）
          })
            .then(start).catch(err => {
              console.log(err);
              Taro.showToast({ title: '出错了', icon: 'none' });
            })
        }}
      >
        setBackgroundTextStyle【iOS】
      </Button>
      <Button
        className='btn'
        type='primary'
        onClick={() => {
          Taro.setBackgroundColor({
            backgroundColor: randomColor(), // 下拉时，loading 的样式（仅Android）
          }).then(start).catch(() => {
            Taro.showToast({ title: '出错了', icon: 'none' });
          });
        }}
      >
        setBackgroundColor【Android】
      </Button>
    </View>
  )
}

export default Index;
