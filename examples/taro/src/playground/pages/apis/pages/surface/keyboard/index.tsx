import { useCallback, useEffect, useState } from 'react';
import Taro from '@tarojs/taro';
import { View, Button, Text, Input } from '@tarojs/components';

import './index.scss'

/**
 * 界面-键盘
 * @returns 
 */
const Index = () => {
  const [value, setValue] = useState('');

  const [first, setFirst] = useState('未监听')
  const [second, setSecond] = useState('未监听')
  const _handleCallback1 = useCallback(({ height }) => setFirst(height + ' px'), [])
  const _handleCallback2 = useCallback(({ height }) => setSecond(height + ' px'), [])
  useEffect(() => () => {
    Taro.offKeyboardHeightChange(_handleCallback1)
    Taro.offKeyboardHeightChange(_handleCallback2)
  }, [_handleCallback1, _handleCallback2])

  return (
    <View className="api-page">
      <View className="api-page__body">
        <Text>键盘高度 · C1 {first}　C2 {second}</Text>
        <View className='common-border'>
          <View className='input-wrap'>
            <Text className='input-wrap-text'>输入框: </Text>
            <Input
              className='input-wrap-input'
              type='text'
              placeholder='输入 hide 隐藏键盘'
              value={value}
              onInput={e => {
                setValue(e.detail.value);
                if (e.detail.value === 'hide') {
                  Taro.hideKeyboard({
                    success: res => {
                      console.log('隐藏键盘', res)
                    }
                  });
                }
              }}
            />
          </View>
        </View>
        <Button
          type="primary"
          className="api-page-btn-success"
          onClick={() => {
            Taro.onKeyboardHeightChange(_handleCallback1);
            setFirst('等待键盘变化')
          }}
        >Taro.onKeyboardHeightChange(C1)</Button>
        <Button
          type="primary"
          className="api-page-btn-success"
          onClick={() => {
            Taro.onKeyboardHeightChange(_handleCallback2);
            setSecond('等待键盘变化')
          }}
        >Taro.onKeyboardHeightChange(C2)</Button>
        <Button
          type="primary"
          className="api-page-btn-warning"
          onClick={() => {
            Taro.offKeyboardHeightChange(_handleCallback1);
            setFirst('已取消')
          }}
        >Taro.offKeyboardHeightChange(C1)</Button>
        <Button
          type="primary"
          className="api-page-btn-warning"
          onClick={() => {
            Taro.offKeyboardHeightChange(_handleCallback2);
            setSecond('已取消')
          }}
        >Taro.offKeyboardHeightChange(C2)</Button>
        <Button
          type="primary"
          className="api-page-btn-error"
          onClick={() => {
            Taro.offKeyboardHeightChange(_handleCallback1)
            Taro.offKeyboardHeightChange(_handleCallback2)
            setFirst('已取消')
            setSecond('已取消')
          }}
        >取消本页两组监听</Button>
      </View>
    </View>
  )
}

export default Index;
