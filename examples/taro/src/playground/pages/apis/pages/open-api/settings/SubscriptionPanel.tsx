import Taro from '@tarojs/taro'
import { Button, Input, Text, View } from '@tarojs/components'
import { useState } from 'react'

const labels: Record<string, string> = {
  accept: '已允许', reject: '已拒绝', ban: '模板被封禁', filter: '已过滤同名模板', acceptWithAudio: '已允许语音提醒'
}

export default function SubscriptionPanel () {
  const [templates, setTemplates] = useState('')
  const [sn, setSn] = useState('')
  const [modelId, setModelId] = useState('')
  const [ticket, setTicket] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const normal = Taro.canIUse('requestSubscribeMessage')
  const device = Taro.canIUse('requestSubscribeDeviceMessage')

  async function request (action: 'message' | 'device' | 'read' | 'manage') {
    setBusy(true)
    try {
      if (action === 'read' || action === 'manage') {
        const { subscriptionsSetting: prefs } = action === 'read'
          ? await Taro.getSetting({ withSubscriptions: true })
          : await Taro.openSetting({ withSubscriptions: true })
        setMessage(prefs?.mainSwitch ? '已开启通知，已记住 ' + Object.keys(prefs.itemSettings || {}).length + ' 项' : '通知已关闭')
      } else {
        const tmplIds = templates.trim().split(/[\s,，]+/).filter(Boolean)
        const result = action === 'device'
          ? await Taro.requestSubscribeDeviceMessage({ tmplIds, sn, modelId, snTicket: ticket })
          : await Taro.requestSubscribeMessage({ tmplIds })
        setMessage(tmplIds.map((id, i) => '模板 ' + (i + 1) + ' ' + (labels[result[id]] || '未知')).join('，'))
      }
    } catch (error) {
      const { errCode, errMsg } = error as { errCode?: number, errMsg?: string }
      setMessage([errCode, errMsg || '操作失败'].filter(Boolean).join(' '))
    } finally {
      if (action === 'device') setTicket('')
      setBusy(false)
    }
  }

  return <View>
    <Text>订阅消息</Text>
    {(!normal || !device) && <Text>灰色订阅项需要宿主配置对应模板服务并登录账号。</Text>}
    {!normal && <Button disabled>订阅模板消息</Button>}
    {!device && <Button disabled>订阅设备消息</Button>}
    {!normal && !device ? <>
      <Button disabled>查询订阅设置</Button>
      <Button disabled>管理订阅设置</Button>
    </> : (
      <View>
        <Input placeholder='填写 1 到 3 个模板 ID，用逗号隔开' value={templates} onInput={e => setTemplates(e.detail.value)} />
        {normal && <Button disabled={busy} onClick={() => request('message')}>订阅模板消息</Button>}
        {device && <View>
          <Input placeholder='设备型号 ID' value={modelId} onInput={e => setModelId(e.detail.value)} />
          <Input placeholder='设备序列号' value={sn} onInput={e => setSn(e.detail.value)} />
          <Input password placeholder='五分钟内签发的设备票据' value={ticket} onInput={e => setTicket(e.detail.value)} />
          <Button disabled={busy} onClick={() => request('device')}>订阅设备消息</Button>
        </View>}
        <Button disabled={busy} onClick={() => request('read')}>查询订阅设置</Button>
        <Button disabled={busy} onClick={() => request('manage')}>管理订阅设置</Button>
        <Text>{message}</Text>
      </View>
    )}
  </View>
}
