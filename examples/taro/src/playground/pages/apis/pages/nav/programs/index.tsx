import { useEffect, useState } from 'react'
import Taro from '@tarojs/taro'
import { View, Text, Input, Button, Navigator } from '@tarojs/components'
import './index.scss'

export default function Programs () {
  const [step, setStep] = useState(() => {
    const { router, page } = Taro.getCurrentInstance()
    const savedStep = router?.params?.step
    if (router?.params?.from === 'favorite' && savedStep && /^\d{1,8}$/.test(savedStep)) return Number(savedStep)
    const saved = page?.exitState?.step
    return typeof saved === 'number' ? saved : 0
  })
  Taro.useAddToFavorites(() => ({
    title: '小程序间跳转 · 第 ' + step + ' 步',
    query: 'from=favorite&step=' + step
  }))
  Taro.useSaveExitState(() => ({ data: { step }, expireTimeStamp: Date.now() + 30 * 60 * 1000 }))
  const [shortcut, setShortcut] = useState('')
  const checkShortcut = () => Taro.checkIsAddedToMyMiniProgram({
    success: ({ added }) => setShortcut(added ? '已添加到首页' : '未添加到首页'),
    fail: ({ errMsg }) => setShortcut(errMsg)
  })
  const [sharing, setSharing] = useState('')
  Taro.useShareAppMessage(({ from }) => ({
    title: '红糖小程序跳转示例',
    path: '/playground/pages/apis/pages/nav/programs/index?from=' + (from === 'button' ? 'button' : 'menu')
  }))
  Taro.useShareTimeline(() => ({ title: '红糖小程序跳转示例', query: 'from=timeline' }))
  useEffect(() => {
    if (!Taro.canIUse('onCopyUrl')) return
    const onCopy = () => ({ query: 'from=copy' })
    Taro.onCopyUrl(onCopy)
    return () => Taro.offCopyUrl(onCopy)
  }, [])
  const toggle = async (show: boolean) => {
    try {
      if (show) await Taro.showShareMenu({ menus: ['shareAppMessage', 'shareTimeline'] })
      else await Taro.hideShareMenu()
      setSharing(show ? '已显示分享菜单' : '已隐藏分享菜单')
    } catch (error) { setSharing((error as { errMsg: string }).errMsg) }
  }
  const restart = () => Taro.restartMiniProgram({
    path: 'playground/pages/apis/pages/nav/programs/index?from=restart',
    fail: ({ errMsg }) => setStatus(errMsg)
  })
  const [target, setTarget] = useState('')
  const [path, setPath] = useState('')
  const [status, setStatus] = useState('输入已添加的小程序 ID，留空路径会打开首页。')
  const [category, setCategory] = useState(() => Taro.canIUse('getApiCategory') ? Taro.getApiCategory() : 'default')
  const [height, setHeight] = useState('')
  const [source, setSource] = useState(() => Taro.getEnterOptionsSync().referrerInfo?.appId ?? '')
  useEffect(() => {
    const show = () => {
      const { scene, referrerInfo } = Taro.getEnterOptionsSync()
      setSource(referrerInfo?.appId ?? '')
      if (scene === 1038) setStatus('已返回，收到消息 ' + (referrerInfo?.extraData?.result ?? '无'))
    }
    const resized = ({ height, initialHeight }: { height: number, initialHeight: number }) =>
      setHeight('当前高度 ' + Math.round(height) + '，初始高度 ' + Math.round(initialHeight))
    const changed = (event: { apiCategory: ReturnType<typeof Taro.getApiCategory> }) => setCategory(event.apiCategory)
    const sizing = Taro.canIUse('onEmbeddedMiniProgramHeightChange')
    const categories = Taro.canIUse('onApiCategoryChange')
    if (sizing) Taro.onEmbeddedMiniProgramHeightChange(resized)
    if (categories) Taro.onApiCategoryChange(changed)
    Taro.onAppShow(show)
    return () => {
      if (sizing) Taro.offEmbeddedMiniProgramHeightChange(resized)
      if (categories) Taro.offApiCategoryChange(changed)
      Taro.offAppShow(show)
    }
  }, [])
  const destination = {
    appId: target.trim(), path: path.trim(), extraData: { from: 'playground' }
  }
  const open = async (embedded: boolean) => {
    if (!destination.appId) return setStatus('请先输入目标小程序 ID')
    if (!Taro.canIUse(embedded ? 'openEmbeddedMiniProgram' : 'navigateToMiniProgram')) {
      return setStatus('当前环境不支持此方式')
    }
    try {
      if (embedded) await Taro.openEmbeddedMiniProgram({ ...destination, allowFullScreen: true })
      else await Taro.navigateToMiniProgram(destination)
      setStatus('已打开目标小程序')
    } catch (error) { setStatus((error as { errMsg: string }).errMsg) }
  }
  const reply = () => {
    Taro.postMessageToReferrerMiniProgram({ extraData: { result: '已查看' } })
    setStatus('消息将在返回时送达')
  }
  const back = async () => {
    try { await Taro.navigateBackMiniProgram({ extraData: { result: '已完成' } }) }
    catch (error) { setStatus((error as { errMsg: string }).errMsg) }
  }
  return <View className='api-page'>
    {Taro.canIUse('restartMiniProgram') && <View className='api-block'>
      <Text className='api-heading'>重启与返回</Text>
      <Text className='api-status'>{Taro.getEnterOptionsSync().query?.from === 'restart'
        ? '已重启并返回本页' : '重启后将清空本次页面栈，并重新打开此页。'}</Text>
      <Button className='api-alternate' onClick={restart}>重启当前小程序并返回本页</Button>
    </View>}
    <View className='api-block'>
      <Text className='api-heading'>退出状态</Text>
      <Text className='api-status'>当前步骤 {step}。关闭小程序后，30 分钟内从首页入口重新打开可继续。</Text>
      <Button className='api-alternate' onClick={() => setStep(n => n + 1)}>下一步</Button>
      {Taro.canIUse('onAddToFavorites') && <Text className='api-status'>
        在右上角菜单点「收藏本页」，再从「我的收藏」打开，可回到收藏时的步骤。
      </Text>}
    </View>
    <View className='api-block'>
      <Text className='api-heading'>打开其他小程序</Text>
      <Text className='api-status'>{status}</Text>
      <Input className='program-input' placeholder='目标小程序 ID' value={target} onInput={e => setTarget(e.detail.value)} />
      <Input className='program-input' placeholder='可选路径，如 pages/index/index?id=5' value={path} onInput={e => setPath(e.detail.value)} />
      <Button className='api-page-btn' type='primary' onClick={() => open(false)}>全屏打开</Button>
      <Button className='api-alternate' onClick={() => open(true)}>半屏打开</Button>
      {!!destination.appId && <Navigator target='miniProgram' {...destination}
        onFail={() => setStatus('组件跳转失败')}><Text className='program-link'>通过 Navigator 打开</Text></Navigator>}
    </View>
    <View className='api-block'>
      <Text className='api-heading'>分享当前页面</Text>
      <Text className='api-status'>只分享演示页，不带上面填写的目标和路径。</Text>
      <Button className='api-alternate' id='share-demo' openType='share' disabled={!Taro.canIUse('button.open-type.share')}>分享此页</Button>
      <Button className='api-alternate' disabled={!Taro.canIUse('showShareMenu')} onClick={() => toggle(true)}>显示分享菜单</Button>
      <Button className='api-alternate' disabled={!Taro.canIUse('hideShareMenu')} onClick={() => toggle(false)}>隐藏分享菜单</Button>
      {!!sharing && <Text className='api-status'>{sharing}</Text>}
    </View>
    <View className='api-block'>
      <Text className='api-heading'>快捷入口与来源</Text>
      <Button className='api-alternate' disabled={!Taro.canIUse('checkIsAddedToMyMiniProgram')} onClick={checkShortcut}>查询首页快捷入口</Button>
      {!!shortcut && <Text className='api-status'>{shortcut}</Text>}
      <Text className='api-status'>运行类别 {category}</Text>
      {!!height && <Text className='api-status'>{height}</Text>}
      <Text className='api-status'>来源 {source || '无'}</Text>
      {Taro.canIUse('postMessageToReferrerMiniProgram') && <Button className='api-alternate' onClick={reply}>设置返回消息</Button>}
      {Taro.canIUse('navigateBackMiniProgram') && <Button className='api-alternate' onClick={back}>返回并确认完成</Button>}
    </View>
  </View>
}
