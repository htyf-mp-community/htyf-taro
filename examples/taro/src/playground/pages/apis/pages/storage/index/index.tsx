import { useEffect, useState } from 'react';
import Taro from '@tarojs/taro';
import { storageApi } from '../../../../../platform/storage';
import { View, Text, Button, Input, Switch } from '@tarojs/components';

import './index.scss'

// The platform provides onBackgroundFetchData without a matching off method.
const subscriptions = new WeakMap<object, Set<(message: string) => void>>()

function BackgroundFetch () {
  const [message, show] = useState('尚未读取缓存')
  const [token, setToken] = useState('')
  const describe = (kind: string, time: number) =>
    time ? (kind === 'pre' ? '预拉取' : '周期更新') + ' · ' + new Date(time).toLocaleString() : '等待缓存写入'

  useEffect(() => {
    if (!Taro.canIUse('onBackgroundFetchData')) return
    let listeners = subscriptions.get(Taro)
    if (!listeners) {
      listeners = new Set()
      subscriptions.set(Taro, listeners)
      Taro.onBackgroundFetchData(event => {
        listeners?.forEach(fn => fn(describe(event.fetchType, event.timeStamp)))
      })
    }
    listeners.add(show)
    return () => { listeners.delete(show) }
  }, [])

  async function read (fetchType: 'pre' | 'periodic') {
    if (!Taro.canIUse('getBackgroundFetchData.object.fetchType.' + fetchType)) {
      show('宿主尚未配置此下载地址')
      return
    }
    try {
      const result = await Taro.getBackgroundFetchData({ fetchType })
      show(describe(fetchType, result.timeStamp))
    } catch { show('暂无缓存') }
  }

  return (
    <View className='api-page-content common-border'>
      <Text>后台数据</Text>
      <Input password value={token} placeholder='输入测试用登录态' onInput={event => setToken(event.detail.value)} />
      <Button disabled={!token} onClick={async () => {
        try {
          await Taro.setBackgroundFetchToken({ token })
          setToken('')
          show('登录态已保存')
        } catch { show('保存失败') }
      }}>保存测试登录态</Button>
      <Button onClick={async () => {
        try {
          const result = await Taro.getBackgroundFetchToken()
          show(result.token ? '已设置登录态' : '未设置登录态')
        } catch { show('未读取到登录态') }
      }}>检查登录态</Button>
      {(!Taro.canIUse('getBackgroundFetchData.object.fetchType.pre') || !Taro.canIUse('getBackgroundFetchData.object.fetchType.periodic')) &&
        <Text>灰色缓存项需宿主注册对应的后台拉取服务，仅保存登录态不能启用拉取。</Text>}
      <Button disabled={!Taro.canIUse('getBackgroundFetchData.object.fetchType.pre')} onClick={() => read('pre')}>读取预拉取缓存</Button>
      <Button disabled={!Taro.canIUse('getBackgroundFetchData.object.fetchType.periodic')} onClick={() => read('periodic')}>读取周期缓存</Button>
      <Text>{message}</Text>
    </View>
  )
}

/**
 * 数据缓存
 * @returns 
 */
const Index = () => {

  const available = Taro.canIUse('setStorage.object.encrypt') && Taro.canIUse('getStorage.object.encrypt')
  const [encrypt, setEncrypt] = useState(false)
  const [key, setKey] = useState('关键字');
  const [allKey, setAllKey] = useState<string[]>([]);
  const [data, setValue] = useState('值');

  const _onInputKey = (e: {detail: {value: string}}) => {
    setKey(e.detail.value);
  }

  const _onInputValue = (e: {detail: {value: string}}) => {
    setValue(e.detail.value);
  }

  const _getStorageInfo = () => {
    storageApi.getStorageInfo({
      success: res => {
        setAllKey(res.keys);
      },
    }).catch(showFailure)
  }

  const showFailure = (error: unknown) => {
    Taro.showToast({ title: (error as {errMsg?: string})?.errMsg || String(error), icon: 'none' })
  }

  return (
    <View className="api-page">
      <View className='api-page-inputs common-border'>
        <View className='input-wrap'>
          <Text className='input-wrap-text'>key   : </Text>
          <Input
            className='input-wrap-input'
            type='text'
            placeholder='请输入key值'
            value={key}
            onInput={_onInputKey}
          />
        </View>
        <View className='input-wrap'>
          <Text>value: </Text>
          <Input
            className='input-wrap-input'
            type='text'
            placeholder='请输入value值'
            value={data}
            onInput={_onInputValue}
          />
        </View>
      </View>
      <View className="api-page-content common-border">
        <View className="input-wrap">
          <Text>加密存储</Text>
          <Switch checked={encrypt} disabled={!available} onChange={e => setEncrypt(e.detail.value)} />
        </View>
        <Text>{available ? '异步读写需保持相同的加密设置。加密记录不能同步读取。' : '当前宿主未提供加密存储，请更新红糖云服。'}</Text>
      </View>
      <View className="api-page-btns">
        <Button
          type="primary"
          className="api-page-btn-success"
          onClick={() => {
            storageApi.setStorage({
              encrypt,
              key: key,
              data: data
            }).then(() => {
              Taro.showToast({ title: '设置成功：' + key, icon: 'none' })
              _getStorageInfo();
            }).catch(showFailure);
          }}
        >Taro.setStorage</Button>
        <Button
          type="primary"
          className="api-page-btn-success"
          onClick={() => {
            storageApi.getStorage({
              encrypt,
              key: key,
              success: res => {
                Taro.showToast({ title: String(res.data), icon: 'none' })
              }
            }).catch(showFailure)
          }}
        >Taro.getStorage</Button>
        <Button
          type="primary"
          className="api-page-btn-success"
          onClick={_getStorageInfo}
        >Taro.getStorageInfo</Button>
        <Button
          type="primary"
          className="api-page-btn-success"
          onClick={() => {
            storageApi.clearStorage().then(() => {
              Taro.showToast({ title: '清除成功', icon: 'none' });
              _getStorageInfo();
            }).catch(showFailure);
          }}
        >Taro.clearStorage</Button>
        <Button disabled={encrypt} onClick={() => {
          storageApi.setStorageSync(key, data)
          _getStorageInfo()
        }}>Taro.setStorageSync</Button>
        <Button disabled={encrypt} onClick={() => {
          try {
            const value = storageApi.getStorageSync(key)
            Taro.showToast({ title: value === '' ? '空值或键不存在' : String(value), icon: 'none' })
          } catch (error) { showFailure(error) }
        }}>Taro.getStorageSync</Button>
        <Button onClick={() => {
          storageApi.removeStorageSync(key)
          _getStorageInfo()
        }}>Taro.removeStorageSync</Button>
      </View>
      <View className='api-page-content common-border'>
        <Text>Storage keys: {allKey.join('、')}</Text>
      </View>
      {Taro.canIUse('setBackgroundFetchToken') && <BackgroundFetch />}
    </View>
  )
}

export default Index;