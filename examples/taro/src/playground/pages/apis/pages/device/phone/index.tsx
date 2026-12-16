import { useRef, useState } from 'react'
import Taro, { useUnload } from '@tarojs/taro'
import { Button, View, Text, Input } from '@tarojs/components'
import './index.scss'

export default function Phone () {
  const [phone, setPhone] = useState('')
  const [name, setName] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const active = useRef(true)
  useUnload(() => { active.current = false })

  async function run (operation: () => Promise<unknown>, label: string) {
    setBusy(true)
    setMessage('')
    try {
      await operation()
      if (active.current) setMessage(label)
    } catch (error) {
      if (active.current) setMessage(String((error as { errMsg?: string })?.errMsg || '操作失败'))
    } finally {
      if (active.current) setBusy(false)
    }
  }

  function event () {
    const startTime = Math.floor(Date.now() / 1000) + 3600
    return { title: '红糖云服体验', startTime, endTime: String(startTime + 1800), alarmOffset: 300 }
  }

  return (
    <View className='api-page'>
      <View className='api-page__body'>
        <View className='common-border'>
          <Text>所选姓名和电话只在本页显示，可随时清空。</Text>
          <Input placeholder='姓名' value={name} onInput={e => setName(e.detail.value)} />
          <Input type='text' placeholder='电话号码' value={phone} onInput={e => setPhone(e.detail.value)} />
          <Button disabled={busy || !Taro.canIUse('chooseContact')} onClick={() => run(async () => {
            const contact = await Taro.chooseContact({})
            if (active.current) {
              setName(contact.displayName)
              setPhone(contact.phoneNumber)
            }
          }, '已选择联系人')}>选择联系人</Button>
          <Button disabled={busy || !name.trim() || !Taro.canIUse('addPhoneContact')} onClick={() => run(
            () => Taro.addPhoneContact({ firstName: name, mobilePhoneNumber: phone }), '已保存联系人'
          )}>新增联系人</Button>
          <Button disabled={busy || !phone.trim()} onClick={() => run(
            () => Taro.makePhoneCall({ phoneNumber: phone }), '已请求拨号'
          )}>Taro.makePhoneCall</Button>
          <Button disabled={busy} onClick={() => { setPhone(''); setName(''); setMessage('') }}>清空</Button>
        </View>
        <View className='common-border'>
          <Text>一小时后开始，持续 30 分钟，提前 5 分钟提醒。请在系统界面确认或取消。</Text>
          <Button disabled={busy || !Taro.canIUse('addPhoneCalendar')} onClick={() => run(
            () => Taro.addPhoneCalendar(event()), '已添加日程'
          )}>添加日程</Button>
          <Button disabled={busy || !Taro.canIUse('addPhoneRepeatCalendar')} onClick={() => run(() => {
            const options = event()
            return Taro.addPhoneRepeatCalendar({ ...options, repeatInterval: 'week', repeatEndTime: options.startTime + 14 * 86400 })
          }, '已添加每周日程')}>每周重复，持续两周</Button>
        </View>
        <Text>{message}</Text>
      </View>
    </View>
  )
}
