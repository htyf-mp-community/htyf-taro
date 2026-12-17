import Taro from '@tarojs/taro';
import { useCallback, useEffect, useRef, useState } from "react";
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

  const [watch, setWatch] = useState<'idle' | 'starting' | 'active'>('idle')
  const owned = useRef(false)
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    const failed = ({ errMsg }: Taro.onLocationChangeError.CallbackResult) => {
      if (!owned.current) return
      owned.current = false
      setWatch('idle')
      setMessage(errMsg || '定位中断')
    }
    Taro.onLocationChangeError(failed)
    return () => {
      mounted.current = false
      Taro.offLocationChangeError(failed)
      Taro.offLocationChange(_handleCallback1)
      Taro.offLocationChange(_handleCallback2)
      if (owned.current) void Promise.resolve(Taro.stopLocationUpdate({})).catch(() => {})
      owned.current = false
    }
  }, [_handleCallback1, _handleCallback2])

  async function start() {
    if (watch !== 'idle') return
    setWatch('starting')
    setMessage('')
    try {
      await Taro.startLocationUpdate({})
      // Authorization may finish after the page has already been popped.
      if (!mounted.current) {
        await Taro.stopLocationUpdate({})
        return
      }
      owned.current = true
      setWatch('active')
    } catch (error) {
      if (!mounted.current) return
      setWatch('idle')
      setMessage((error as { errMsg: string }).errMsg || '启动定位失败')
    }
  }

  async function stop() {
    if (!owned.current) return
    try {
      await Taro.stopLocationUpdate({})
      owned.current = false
      setWatch('idle')
      setMessage('已停止定位')
    } catch (error) {
      setMessage((error as { errMsg: string }).errMsg || '停止定位失败')
    }
  }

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
            Taro.offLocationChange(_handleCallback1)
            Taro.offLocationChange(_handleCallback2)
          }}
        >取消本页两组监听</Button>
        <Text>{watch === 'active' ? '连续定位中，退出页面后停止' : watch === 'starting' ? '正在启动定位…' : '连续定位未启动'}</Text>
        <Button type="primary" className="api-page-btn-success" disabled={watch !== 'idle'}
          onClick={start}>Taro.startLocationUpdate()</Button>
        <Button type="primary" className="api-page-btn-error" disabled={watch !== 'active'}
          onClick={stop}>Taro.stopLocationUpdate()</Button>
      </View>
    </View>
  )
}

export default Index;
