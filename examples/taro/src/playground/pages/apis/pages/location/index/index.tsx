import Taro from '@tarojs/taro';
import { useCallback, useState } from "react";
import { View, Button, Text } from '@tarojs/components';
import JSONTree from '../../../../components/jsontree';
import { hadlePermissionsDeny } from '../../../../utils/index';

import './index.scss'

/**
 * 设备-位置
 */
const Index = () => {
  const [location, setLocation] = useState({});
  const [location1, setLocation1] = useState({});
  const [location2, setLocation2] = useState({});

  const [selection, setSelection] = useState<Taro.choosePoi.SuccessCallbackResult>()
  const [message, setMessage] = useState('')
  const [picking, setPicking] = useState(false)
  const choose = async () => {
    if (picking) return
    setPicking(true)
    setSelection(undefined)
    setMessage('')
    try {
      setSelection(await Taro.choosePoi({}))
    } catch (error) {
      setMessage((error as {errMsg: string}).errMsg)
    } finally {
      setPicking(false)
    }
  }

  const _handleCallback1 = useCallback((res: Taro.onLocationChange.CallbackResult) => {
    setLocation1(res)
  }, []);

  const _handleCallback2 = useCallback((res: Taro.onLocationChange.CallbackResult) => {
    setLocation2(res)
  }, []);

  return (
    <View className="api-page">
      <View className="api-page__body">
        <Button type="primary" className="api-page-btn-success" disabled={picking || !Taro.canIUse('choosePoi')}
          onClick={choose}>Taro.choosePoi</Button>
        {selection && <View>
          <Text>{selection.type === 1 ? '城市' : '精确地点'} · {selection.name}</Text>
          <JSONTree data={selection} />
        </View>}
        {!!message && <Text>{message}</Text>}
        <Button
          type="primary"
          className="api-page-btn-success"
          onClick={() => {
            Taro.getLocation({
              success: res => {
                setLocation(res)
              },
            }).catch(err => {
              if (/deny|denied/.test(err.errMsg)) hadlePermissionsDeny({ perssionText: '位置' })
              else setMessage(err.errMsg)
            })
          }}
        >Taro.getLocation</Button>
        <JSONTree data={location} />
        <Button
          type="primary"
          className="api-page-btn-success"
          onClick={() => {
            Taro.onLocationChange(_handleCallback1)
          }}
        >Taro.onLocationChange(C1)</Button>
        <JSONTree data={location1} />
        <Button
          type="primary"
          className="api-page-btn-success"
          onClick={() => {
            Taro.onLocationChange(_handleCallback2)
          }}
        >Taro.onLocationChange(C2)</Button>
        <JSONTree data={location2} />
        <Button
          type="primary"
          className="api-page-btn-warning"
          onClick={() => {
            Taro.offLocationChange(_handleCallback1)
          }}
        >Taro.offLocationChange(C1)</Button>
        <Button
          type="primary"
          className="api-page-btn-warning"
          onClick={() => {
            Taro.offLocationChange(_handleCallback2)
          }}
        >Taro.offLocationChange(C2)</Button>
        <Button
          type="primary"
          className="api-page-btn-warning"
          onClick={() => {
            //@ts-ignore
            Taro.offLocationChange();
          }}
        >Taro.offLocationChange()</Button>
        <Button
          type="primary"
          className="api-page-btn-success"
          onClick={() => {
            Taro.startLocationUpdate({})
          }}
        >Taro.startLocationUpdate()</Button>
        <Button
          type="primary"
          className="api-page-btn-error"
          onClick={() => {
            Taro.stopLocationUpdate({
              success: () => Taro.showToast({ title: 'stop 成功', icon: 'none' })
            })
          }}
        >Taro.stopLocationUpdate()</Button>
      </View>
    </View>
  )
}

export default Index;
