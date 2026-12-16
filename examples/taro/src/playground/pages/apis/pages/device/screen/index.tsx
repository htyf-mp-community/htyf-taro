import { useCallback, useEffect, useRef, useState } from "react";
import Taro, { useDidHide } from "@tarojs/taro";
import { Button, View, Text } from "@tarojs/components";

import "./index.scss";

/**
 * 设备-屏幕
 * @returns 
 */
const Index = () => {

  const [value, setValue] = useState(0.5);

  useEffect(() => {
    if (!Taro.canIUse("getScreenBrightness")) return;
    Taro.getScreenBrightness({
      success: res => {
        setValue(res.value)
      }
    })
  }, []);

  const _onPressControl = (isAdd: boolean) => {
    if (isAdd) {
      const _value = Number((value + 0.1).toFixed(1));
      setValue(_value > 1 ? 1 : _value);
    } else {
      const _value = Number((value - 0.1).toFixed(1));
      setValue(_value < 0 ? 0 : _value);
    }
  }

  const canCapture = Taro.canIUse('onUserCaptureScreen')
  const canListen = Taro.canIUse('onScreenRecordingStateChanged')
  const canRead = Taro.canIUse('getScreenRecordingState')
  const canProtect = Taro.canIUse('setVisualEffectOnCapture.object.visualEffect.hidden')
  const [listening, setListening] = useState(false)
  const [shots, setShots] = useState(0)
  const [recording, setRecording] = useState('尚未查询')
  const [effect, setEffect] = useState('未开启')
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const shot = useCallback(() => setShots(n => n + 1), [])
  const changed = useCallback((event: { state: 'start' | 'stop' }) => {
    setRecording(event.state === 'start' ? '正在录屏' : '已停止')
  }, [])
  const stop = useCallback(() => {
    if (canCapture) Taro.offUserCaptureScreen(shot)
    if (canListen) Taro.offScreenRecordingStateChanged(changed)
    setListening(false)
  }, [canCapture, canListen, shot, changed])
  const toggle = () => {
    if (listening) return stop()
    if (canCapture) Taro.onUserCaptureScreen(shot)
    if (canListen) Taro.onScreenRecordingStateChanged(changed)
    setListening(true)
  }
  const read = async () => {
    try {
      const { state } = await Taro.getScreenRecordingState({})
      setRecording(state === 'on' ? '正在录屏' : '已停止')
    } catch { setRecording('查询失败') }
  }
  const reset = useCallback(() => {
    if (timer.current === undefined) return
    clearTimeout(timer.current)
    timer.current = undefined
    setEffect('正在恢复')
    Taro.setVisualEffectOnCapture({ visualEffect: 'none' })
      .then(() => setEffect('未开启'), () => setEffect('恢复失败'))
  }, [])
  const protect = () => {
    if (timer.current !== undefined) return reset()
    timer.current = setTimeout(reset, 10000)
    setEffect('正在开启')
    Taro.setVisualEffectOnCapture({ visualEffect: 'hidden' }).then(() => {
      if (timer.current !== undefined) setEffect('已开启，10 秒后自动恢复')
    }, () => {
      clearTimeout(timer.current)
      timer.current = undefined
      setEffect('开启失败')
    })
  }
  useDidHide(() => { stop(); reset() })
  useEffect(() => () => { stop(); reset() }, [stop, reset])

  return (
    <View className="api-page">
      <View className="api-page__body">
        <View className="control common-border">
          <View className="control-btn" onClick={() => _onPressControl(false)}>
            <Text className="control-btn-txt">－</Text>
          </View>
          <Text className="control-value">{value}</Text>
          <View className="control-btn" onClick={() => _onPressControl(true)}>
            <Text className="control-btn-txt">＋</Text>
          </View>
        </View>
        <Button
          type="primary"
          className="api-page-btn-success"
          onClick={() => {
            console.log('设置亮度', value);
            Taro.setScreenBrightness({ value, success: res => {
              console.log("设置亮度成功", res);
            } });
          }}
        >
          Taro.setScreenBrightness()
        </Button>
        <Button
          type="primary"
          className="api-page-btn-success"
          onClick={async () => {
            const res = await Taro.getScreenBrightness();
            Taro.showToast({
              title: `亮度：${res.value}`,
            })
          }}
        >
          Taro.getScreenBrightness()
        </Button>
        <Button
          type="primary"
          className="api-page-btn-warning"
          onClick={async () => {
            Taro.setKeepScreenOn({
              keepScreenOn: true,
              success: () => {
                Taro.showToast({ title: 'keepScreenOn： true', icon: 'none' });
              }
            })
          }}
        >
          Taro.setKeepScreenOn(true)
        </Button>
        <Button
          type="primary"
          className="api-page-btn-warning"
          onClick={async () => {
            Taro.setKeepScreenOn({
              keepScreenOn: false,
              success: () => {
                Taro.showToast({ title: 'keepScreenOn： false', icon: 'none' });
              }
            })
          }}
        >
          Taro.setKeepScreenOn(false)
        </Button>
        <View className='screen-events'>
          <Text className='screen-title'>截屏与录屏</Text>
          <Text>仅在本页开启监听，系统可能提示截屏已被检测。不会读取图片内容。</Text>
          <Text>{canCapture ? '收到截屏通知 ' + shots + ' 次' : '当前环境不支持截屏通知'}</Text>
          <Text>{canListen || canRead ? '录屏状态 ' + recording : '当前环境不支持录屏状态'}</Text>
          {(canCapture || canListen) && <Button onClick={toggle}>{listening ? '停止监听' : '开始监听'}</Button>}
          {canRead && <Button onClick={read}>查询录屏状态</Button>}
          {canProtect && <>
            <Text>iOS 仅在录屏时遮挡内容。Android 开启后会限制截屏和录屏。</Text>
            <Text>内容保护 {effect}</Text>
            <Button onClick={protect}>{timer.current !== undefined ? '立即恢复' : '保护内容 10 秒'}</Button>
          </>}
        </View>
      </View>
    </View>
  )
}

export default Index
