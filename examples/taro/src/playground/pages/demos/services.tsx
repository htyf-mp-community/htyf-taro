import { useState } from 'react'
import Taro from '@tarojs/taro'
import { ChannelLive, ChannelVideo, FunctionalPageNavigator, OfficialAccount, Text, View } from '@tarojs/components'
import { Unavailable } from './Unavailable.htyf'
import { Action, Actions, Control, Hint, Listen } from './shared'
import { enablePrompt } from './PrivacyPrompt'
import './index.scss'

export function Services() {
  return <>
    <Hint>自定义隐私提示会保留到本次小程序关闭。已授权时不会重复弹出。</Hint>
    <Actions items={{
      '启用自定义隐私提示': enablePrompt,
      '测试隐私授权': () => Taro.requirePrivacyAuthorize({}),
      '上报示例事件': () => Taro.reportAnalytics('playground_demo', { source: 'manual' }),
      '上报计数 1': () => Taro.reportMonitor('playground_demo', 1)
    }} />
    <Listen name='VoIPChatStateChanged' on={Taro.onVoIPChatStateChanged} off={Taro.offVoIPChatStateChanged} />
  </>
}

// Only exercise missing-service callbacks. Never submit real payment or identity requests.
const reserved = {
  addCard: Taro.addCard,
  authPrivateMessage: Taro.authPrivateMessage,
  authorizeForMiniProgram: Taro.authorizeForMiniProgram,
  checkIsSupportFacialRecognition: Taro.checkIsSupportFacialRecognition,
  chooseInvoice: Taro.chooseInvoice,
  chooseMessageFile: Taro.chooseMessageFile,
  faceVerifyForPay: Taro.faceVerifyForPay,
  getChannelsLiveInfo: Taro.getChannelsLiveInfo,
  getChannelsLiveNoticeInfo: Taro.getChannelsLiveNoticeInfo,
  getChannelsShareKey: Taro.getChannelsShareKey,
  getGroupEnterInfo: Taro.getGroupEnterInfo,
  getShareInfo: Taro.getShareInfo,
  getSkylineInfo: Taro.getSkylineInfo,
  getSkylineInfoSync: Taro.getSkylineInfoSync,
  getUserCryptoManager: Taro.getUserCryptoManager,
  getWeRunData: Taro.getWeRunData,
  openBusinessView: Taro.openBusinessView,
  openCard: Taro.openCard,
  openChannelsActivity: Taro.openChannelsActivity,
  openChannelsEvent: Taro.openChannelsEvent,
  openChannelsLive: Taro.openChannelsLive,
  openChannelsUserProfile: Taro.openChannelsUserProfile,
  openCustomerServiceChat: Taro.openCustomerServiceChat,
  openHKOfflinePayView: Taro.openHKOfflinePayView,
  openOfficialAccountArticle: Taro.openOfficialAccountArticle,
  openSingleStickerView: Taro.openSingleStickerView,
  openStickerIPView: Taro.openStickerIPView,
  openStickerSetView: Taro.openStickerSetView,
  pluginLogin: Taro.pluginLogin,
  preloadSkylineView: Taro.preloadSkylineView,
  requestCommonPayment: Taro.requestCommonPayment,
  requestMerchantTransfer: Taro.requestMerchantTransfer,
  requestOrderPayment: Taro.requestOrderPayment,
  requestPayment: Taro.requestPayment,
  requestPluginPayment: Taro.requestPluginPayment,
  requestVirtualPayment: Taro.requestVirtualPayment,
  reserveChannelsLive: Taro.reserveChannelsLive,
  setTopBarText: Taro.setTopBarText,
  shareToWeRun: Taro.shareToWeRun,
  showRedPackage: Taro.showRedPackage,
  startFacialRecognitionVerify: Taro.startFacialRecognitionVerify,
  startFacialRecognitionVerifyAndUploadVideo: Taro.startFacialRecognitionVerifyAndUploadVideo,
  updateWeChatApp: Taro.updateWeChatApp,
}
type CallbackResult = { errMsg?: string, errCode?: number }
type Probe = (options: {
  success: (v: CallbackResult) => void, fail: (v: CallbackResult) => void, complete: () => void
}) => Promise<unknown> | void

export function probe(name: string) {
  if (Taro.canIUse(name)) return '宿主已配置，示例不发送真实业务请求'
  if (name === 'getSkylineInfoSync') return Taro.getSkylineInfoSync()
  if (name === 'getUserCryptoManager') return !!Taro.getUserCryptoManager()
  const method = reserved[name as keyof typeof reserved] as Probe
  return new Promise<string>((resolve, reject) => {
    const log: string[] = []
    const timer = setTimeout(() => reject(Error('等待宿主回调超时')), 3000)
    function finish() {
      clearTimeout(timer)
      resolve(log.join('\n'))
    }
    try {
      const result = method({
        success: () => log.push('success'),
        fail: e => log.push('fail · ' + (e.errMsg || e.errCode)),
        complete: () => { log.push('complete'); finish() }
      })
      result?.then(finish, e => { if (!log.length) log.push(e?.errMsg || '调用失败'); finish() })
    } catch (err) { clearTimeout(timer); reject(err) }
  })
}

export function Reserved({ names }: { names: string[] }) {
  const [diagnostics, toggle] = useState(false)
  const available = names.filter(name => Taro.canIUse(name))
  const missing = names.filter(name => !available.includes(name))
  return <>
    {!!available.length && <Hint>已配置的微信服务只检查状态，不发送交易或认证请求。</Hint>}
    {available.map(name => <Action key={name} label={name} run={() => probe(name)} />)}
    {!!missing.length && <>
      <Unavailable title='微信服务' labels={missing} reason='此宿主未配置以下微信服务。需接入微信侧服务并配置小程序权限后才能办理业务。' />
      <Control label={diagnostics ? '收起回调检查' : '展开回调检查'} run={() => toggle(!diagnostics)} />
      {diagnostics && <>
        <Hint>仅检查未配置时的失败回调或同步错误，不执行业务。</Hint>
        {missing.map(name => <Action key={name} label={'检查 ' + name} run={() => probe(name)} />)}
      </>}
    </>}
  </>
}

export function WechatViews() {
  const [events, set] = useState<string[]>([])
  const [show, mount] = useState(false)
  const live = Taro.canIUse('channel-live')
  const video = Taro.canIUse('channel-video')
  const account = Taro.canIUse('official-account')
  const navigator = Taro.canIUse('functional-page-navigator')
  const missing = [!live && 'ChannelLive', !video && 'ChannelVideo', !account && 'OfficialAccount',
    !navigator && 'FunctionalPageNavigator'].filter((name): name is string => !!name)
  const error = (name: string) => () => set(prev => [...prev.slice(-3), name + ' · 当前宿主未提供服务或内容'])
  return <>
    {!!missing.length && <Unavailable title='微信组件' labels={missing} reason='当前宿主未提供对应的微信组件和内容服务。' />}
    {missing.length < 4 && <Action label='用示例 ID 挂载可用组件' run={() => mount(true)} />}
    {show && <View className='demo-card'>
      {live && <ChannelLive finderUserName='demo' feedId='demo' />}
      {video && <ChannelVideo finderUserName='demo' feedId='demo' autoplay={false} onError={error('ChannelVideo')} />}
      {account && <OfficialAccount onError={error('OfficialAccount')} />}
      {navigator && <FunctionalPageNavigator name='loginAndGetUserInfo' onFail={error('FunctionalPageNavigator')}>
        <Text className='demo-output'>点击测试功能页跳转</Text>
      </FunctionalPageNavigator>}
      <Text>{events.join('\n')}</Text>
    </View>}
  </>
}
