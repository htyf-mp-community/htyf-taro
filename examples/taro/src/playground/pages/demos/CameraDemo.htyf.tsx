import { useState } from 'react'
import Taro from '@tarojs/taro'
import { Camera, Image, Text, Video, View } from '@tarojs/components'
import { Control, Hint } from './shared'
import { DisabledMethods } from './Unavailable.htyf'
import './index.scss'

export default function CameraDemo() {
  const [open, mount] = useState(false)
  const [camera, setCamera] = useState<Taro.CameraContext>()
  const [front, flip] = useState(false)
  const [scan, switchMode] = useState(false)
  const [zoom, setZoom] = useState(1)
  const [max, setMax] = useState(1)
  const [busy, wait] = useState(false)
  const [recording, record] = useState(false)
  const [photo, image] = useState('')
  const [clip, video] = useState('')
  const [message, show] = useState('开启相机后，等待设备报告可用的缩放范围。')
  const supported = Taro.canIUse('camera') && Taro.canIUse('createCameraContext')
  const canZoom = Taro.canIUse('CameraContext.setZoom') && !!camera?.setZoom && max > 1

  function reset() {
    setCamera(undefined)
    setZoom(1)
    setMax(1)
    record(false)
    wait(false)
  }
  function failed(error: { errMsg: string }) {
    wait(false)
    show(error.errMsg)
  }
  function finish({ tempVideoPath }: { tempVideoPath: string }) {
    video(tempVideoPath)
    record(false)
    wait(false)
    show('录像完成')
  }
  function adjust(target: number) {
    if (!camera || !canZoom || busy) return
    wait(true)
    camera.setZoom({ zoom: target, fail: failed, success: result => {
      const actual = (result as { zoom?: number }).zoom ?? target
      setZoom(actual)
      show('缩放已更新 · ' + actual + ' 倍')
      wait(false)
    } })
  }

  return <View className='demo'>
    <View className='demo-card'>
      <Text className='demo-link'>相机 · CameraContext</Text>
      <Hint>需要摄像头和相机授权，录像还需麦克风权限。扫码结果仅在本页显示。</Hint>
      {supported && open && <Camera key={String(front)} id='demo-camera' style={{ width: '100%', height: 240 }}
        devicePosition={front ? 'front' : 'back'} mode={scan ? 'scanCode' : 'normal'}
        onInitDone={e => {
          const next = Taro.createCameraContext()
          setCamera(next)
          setMax(Number(e.detail.maxZoom) || 1)
          show('相机已就绪')
        }}
        onError={() => { reset(); mount(false); show('相机不可用，请检查设备和相机权限。') }}
        onStop={() => { reset(); mount(false); show('相机已停止，请重新开启。') }}
        onScanCode={e => show('扫码结果 · ' + e.detail.result)} />}
      <Text className='demo-output'>{supported ? message : '当前宿主不支持相机组件或相机上下文。'}</Text>
      <View className='demo-controls'>
        <Control label={open ? '关闭相机' : '开启相机'} disabled={!supported || busy || recording}
          run={() => { reset(); mount(!open); show(open ? '相机已关闭' : '等待相机就绪…') }} />
        <Control label={front ? '切换后置' : '切换前置'} disabled={!camera || busy || recording}
          run={() => { reset(); flip(!front); show('正在切换镜头…') }} />
        <Control label={scan ? '退出扫码' : '扫码模式'} disabled={!camera || busy || recording} active={scan}
          run={() => switchMode(!scan)} />
      </View>
      <Hint>镜头缩放 · setZoom · 当前 {zoom}×，最高 {camera ? max + '×' : '待检测'}</Hint>
      <View className='demo-controls'>
        <Control label='缩小' disabled={!canZoom || busy || zoom <= 1} run={() => adjust(Math.max(1, zoom - 0.5))} />
        <Control label='复位 1×' disabled={!canZoom || busy} run={() => adjust(1)} />
        <Control label='放大' disabled={!canZoom || busy || zoom >= max} run={() => adjust(Math.min(max, zoom + 0.5))} />
      </View>
      {camera && (!camera.takePhoto || !camera.startRecord || !camera.stopRecord) &&
        <Hint>宿主未提供完整的拍照或录像接口，缺少的方法已禁用。</Hint>}
      {!canZoom && <Hint>{camera ? '当前镜头或宿主不支持调整缩放。' : '相机就绪后可调整缩放。'}</Hint>}
      <View className='demo-controls'>
        <Control label='拍照' disabled={!camera?.takePhoto || busy || recording || scan} run={() => {
          wait(true)
          camera?.takePhoto({ quality: 'high', fail: failed, success: res => { image(res.tempImagePath); wait(false); show('拍照完成') } })
        }} />
        <Control label='开始录像' disabled={!camera?.startRecord || !camera.stopRecord || busy || recording || scan} run={() => {
          wait(true)
          camera?.startRecord({ timeoutCallback: finish, fail: failed, success: () => { wait(false); record(true); show('正在录像') } })
        }} />
        <Control label='停止录像' disabled={!recording || busy} run={() => {
          wait(true)
          camera?.stopRecord({ success: finish, fail: error => {
            reset()
            mount(false)
            show('录像未完成，请重新开启相机。' + error.errMsg)
          } })
        }} />
      </View>
      <Hint>{scan ? '退出扫码后可拍照和录像。' : '相机就绪后可拍照或开始录像。停止录像后可切换镜头。'}</Hint>
      {!!photo && <Image src={photo} mode='aspectFit' style={{ width: '100%', height: 180 }} />}
      {!!clip && <Video src={clip} controls style={{ width: '100%', height: 180 }} />}
    </View>
    <DisabledMethods factory='createCameraContext' />
  </View>
}
