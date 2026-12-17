import FocusedDemo from '../../../../demos/FocusedDemo'
import { View, Text, Button } from '@tarojs/components'
import { useState } from 'react'
import Taro, { useRouter } from '@tarojs/taro'
import DeviceVoIPPanel from './DeviceVoIPPanel'
import SubscriptionPanel from './SubscriptionPanel'
import UserPanel from './UserPanel'
import JSONTree from '../../../../components/jsontree'

const devices = [
  ['scope.camera', '申请相机权限'],
  ['scope.record', '申请麦克风权限'],
  ['scope.writePhotosAlbum', '申请相册写入权限'],
  ['scope.userFuzzyLocation', '申请模糊位置权限'],
  ['scope.userLocation', '申请精确位置权限']
] as const

export default function Settings () {
  const { focus } = useRouter().params
  const [setting, setSetting] = useState<unknown>({})
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  async function show (work: () => unknown, label: string) {
    setBusy(true)
    try {
      setSetting(await work())
      setMessage(label)
    } catch (err) {
      setSetting({})
      const error = err as { errMsg?: string, message?: string }
      setMessage(error?.errMsg || error?.message || '读取失败')
    } finally {
      setBusy(false)
    }
  }
  function request (scope: string) {
    return show(async () => {
      await Taro.authorize({ scope })
      return Taro.getSetting({})
    }, '已允许，可在小程序设置中修改')
  }
  if (focus === 'subscriptions') return <FocusedDemo focus={focus}><SubscriptionPanel /><DeviceVoIPPanel /></FocusedDemo>
  return (
    <View className='api-page'>
      <View className='api-page__body'>
        <UserPanel />
        <SubscriptionPanel />
        <DeviceVoIPPanel />
        <Text>选择资料后，本页只展示结果状态。关闭窗口后清空本次记录。</Text>
        <Button disabled={busy || !Taro.canIUse('chooseAddress')}
          onClick={() => show(async () => (await Taro.chooseAddress()).errMsg, '已选择收货地址')}>选择收货地址</Button>
        <Button disabled={busy || !Taro.canIUse('chooseInvoiceTitle')}
          onClick={() => show(async () => (await Taro.chooseInvoiceTitle()).errMsg, '已选择发票抬头')}>选择发票抬头</Button>
        <Button disabled={busy || !Taro.canIUse('chooseLicensePlate')}
          onClick={() => show(async () => (await Taro.chooseLicensePlate()).errMsg, '已选择车牌号')}>选择车牌号</Button>
        {(!Taro.canIUse('login') || !Taro.canIUse('checkSession')) &&
          <Text>登录凭证和会话检查需要宿主为当前小程序开通身份服务，并登录账号。</Text>}
          <Button disabled={busy || !Taro.canIUse('login')} onClick={() => show(async () => {
            const result = await Taro.login({ timeout: 10000 })
            return { received: !!result.code, fromCache: !!result.fromCache }
          }, '登录凭证已隐藏')}>获取登录凭证</Button>
          <Button disabled={busy || !Taro.canIUse('checkSession')} onClick={() => show(() => Taro.checkSession(), '登录态检查结果')}>检查登录态</Button>
        <Text>隐私说明和设备权限分别确认。仅查看说明不会记录同意。</Text>
        <Button disabled={busy || !Taro.canIUse('getPrivacySetting')}
          onClick={() => show(() => Taro.getPrivacySetting(), '当前隐私授权')}>查询隐私授权</Button>
        <Button disabled={busy || !Taro.canIUse('openPrivacyContract')}
          onClick={() => show(() => Taro.openPrivacyContract(), '已关闭隐私说明')}>查看隐私说明</Button>
        <Button disabled={busy || !Taro.canIUse('requirePrivacyAuthorize')}
          onClick={() => show(() => Taro.requirePrivacyAuthorize(), '隐私授权已确认')}>申请隐私授权</Button>
        <Text>系统授权由宿主共享。查询时不会申请权限。</Text>
        <Button disabled={busy || !Taro.canIUse('getAppAuthorizeSetting')}
          onClick={() => show(() => Taro.getAppAuthorizeSetting(), '宿主系统授权')}>查询宿主系统授权</Button>
        <Text>小程序授权只对当前应用生效。预先授权不会新增联系人或日程。</Text>
        <Button disabled={busy || !Taro.canIUse('authorize.object.scope.scope.addPhoneContact')}
          onClick={() => request('scope.addPhoneContact')}>申请新增联系人权限</Button>
        <Button disabled={busy || !Taro.canIUse('authorize.object.scope.scope.addPhoneCalendar')}
          onClick={() => request('scope.addPhoneCalendar')}>申请添加日历事件权限</Button>
        <Text>设备权限需要单独确认。申请权限不会拍摄、录音、保存文件或读取坐标。</Text>
        {devices.map(([scope, label]) => (
          <Button key={scope} disabled={busy || !Taro.canIUse('authorize.object.scope.' + scope)}
            onClick={() => request(scope)}>{label}</Button>
        ))}
        <Button disabled={busy} onClick={() => show(() => Taro.getSetting({}), '当前小程序授权')}>Taro.getSetting</Button>
        <Button disabled={busy} onClick={() => show(() => Taro.openSetting({}), '已重新读取授权')}>Taro.openSetting</Button>
        <Text>{message}</Text>
        <JSONTree data={setting} />
      </View>
    </View>
  )
}
