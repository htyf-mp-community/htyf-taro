import Taro from '@tarojs/taro'
import { Button, Input, Text, View } from '@tarojs/components'
import { useState } from 'react'

export default function DeviceVoIPPanel () {
  const [deviceName, setName] = useState('')
  const [modelId, setModel] = useState('')
  const [sn, setSn] = useState('')
  const [ticket, setTicket] = useState('')
  const [groupId, setGroup] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const request = Taro.canIUse('requestDeviceVoIP')
  const query = Taro.canIUse('getDeviceVoIPList')

  async function run (action: 'device' | 'group' | 'list' | 'settings') {
    setBusy(true)
    setMessage('')
    try {
      if (action === 'device' || action === 'group') {
        setTicket('')
        if (action === 'group') await Taro.requestDeviceVoIP({ isGroup: true, groupId })
        else await Taro.requestDeviceVoIP({ modelId, sn, snTicket: ticket, deviceName })
        setMessage(action === 'device' ? '已允许该设备通话' : '已允许该设备组通话')
        return
      }
      if (action === 'settings') await Taro.openSetting({})
      const { list } = await Taro.getDeviceVoIPList({})
      setMessage(list.map(item => (item.group_id ? '设备组 ' + item.group_id : item.model_id + ' 尾号 ' + item.sn.slice(-4)) +
        (item.status === 1 ? ' 已允许' : ' 未授权')).join('，') || '暂无通话授权记录')
    } catch (error) {
      const { errCode, errMsg } = error as {errCode?: number, errMsg?: string}
      setMessage(errCode === 10001 ? '已授权，可在设置中修改' : errMsg || '读取通话授权失败')
    } finally {
      setBusy(false)
    }
  }

  return <View>
    <Text>设备通话授权</Text>
    {(!request || !query) && <Text>灰色操作需要宿主开通设备通话服务、登录账号并绑定设备。</Text>}
    {!request && <><Button disabled>申请单台设备通话</Button><Button disabled>申请设备组通话</Button></>}
    {!query && <><Button disabled>查询通话授权</Button><Button disabled>管理设备通话</Button></>}
    {request && <View>
      <Text>授权不会发起通话。拒绝后可在设置中修改。</Text>
      <Input placeholder='设备名称，最多 13 个字符' value={deviceName} onInput={e => setName(e.detail.value)} />
      <Input placeholder='设备型号 ID' value={modelId} onInput={e => setModel(e.detail.value)} />
      <Input placeholder='设备序列号' value={sn} onInput={e => setSn(e.detail.value)} />
      <Input password placeholder='五分钟内签发的设备票据' value={ticket} onInput={e => setTicket(e.detail.value)} />
      <Button disabled={busy} onClick={() => run('device')}>申请单台设备通话</Button>
      <Input placeholder='设备组 ID' value={groupId} onInput={e => setGroup(e.detail.value)} />
      <Button disabled={busy} onClick={() => run('group')}>申请设备组通话</Button>
    </View>}
    {query && <View>
      <Button disabled={busy} onClick={() => run('list')}>查询通话授权</Button>
      <Button disabled={busy} onClick={() => run('settings')}>管理设备通话</Button>
    </View>}
    <Text>{message}</Text>
  </View>
}
