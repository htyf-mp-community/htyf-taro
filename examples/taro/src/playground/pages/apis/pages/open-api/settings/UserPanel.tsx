import { Button, Image, Input, OpenData, Text, View } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { useState } from 'react'

export default function UserPanel () {
  const [avatar, setAvatar] = useState('')
  const [name, setName] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  async function read (once: boolean) {
    setBusy(true)
    try {
      const result = await (once
        ? Taro.getUserProfile({ desc: '预览匿名资料' })
        : Taro.getUserInfo({ withCredentials: false }))
      setMessage(result.userInfo.nickName)
    } catch (error) {
      setMessage((error as { errMsg?: string }).errMsg || '未获取资料')
    } finally {
      setBusy(false)
    }
  }

  return (
    <View>
      <Text>个人资料预览</Text>
      <Text>头像和昵称只在本页展示，不会上传。</Text>
      <View>
        {avatar ? <Image style={{ width: 64, height: 64 }} src={avatar} /> :
          Taro.canIUse('open-data') && <OpenData type='userAvatarUrl' />}
        {name ? <Text>{name}</Text> : Taro.canIUse('open-data') && <OpenData type='userNickName' />}
      </View>
      {Taro.canIUse('button.open-type.chooseAvatar') && (
        <Button openType='chooseAvatar' onChooseAvatar={event => {
          const { avatarUrl } = event.detail as { avatarUrl?: string }
          if (avatarUrl) setAvatar(avatarUrl)
          setMessage(avatarUrl ? '已选择头像' : '未选择头像')
        }}>选择头像</Button>
      )}
      <Input type='nickname' value={name} maxlength={24} placeholder='输入昵称' onInput={event => setName(event.detail.value)} />
      <Button onClick={() => { setAvatar(''); setName(''); setMessage('') }}>清空预览</Button>
      <Text>以下接口显示匿名资料，不会读取上面填写的内容。</Text>
      {Taro.canIUse('button.open-type.getUserInfo') && (
        <Button disabled={busy} openType='getUserInfo' onGetUserInfo={event =>
          setMessage(event.detail.userInfo?.nickName || '未授权')}>授权获取匿名资料</Button>
      )}
      <Button disabled={busy || !Taro.canIUse('getUserInfo')} onClick={() => read(false)}>读取已授权资料</Button>
      <Button disabled={busy || !Taro.canIUse('getUserProfile')} onClick={() => read(true)}>仅本次获取资料</Button>
      <Text>{message}</Text>
    </View>
  )
}
