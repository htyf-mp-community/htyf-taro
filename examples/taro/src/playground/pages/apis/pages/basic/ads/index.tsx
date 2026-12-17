import { useEffect, useRef, useState } from 'react'
import Taro from '@tarojs/taro'
import { Ad, AdCustom, Button, Text, View } from '@tarojs/components'
import './index.scss'

type Fullscreen = Taro.InterstitialAd | Taro.RewardedVideoAd

export default function Ads () {
  const current = useRef<Fullscreen | null>(null)
  const [status, setStatus] = useState('先加载，再点击展示。示例不会发放实际奖励。')
  const [ready, setReady] = useState(false)
  const [inline, setInline] = useState<'banner' | 'custom' | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [notice, setNotice] = useState('')
  const release = () => {
    const old = current.current
    current.current = null
    old?.destroy()
  }
  useEffect(() => release, [])
  const load = async (rewarded: boolean) => {
    release()
    setReady(false)
    if (!Taro.canIUse(rewarded ? 'createRewardedVideoAd' : 'createInterstitialAd')) {
      setStatus('当前宿主未开放此类广告')
      return
    }
    setStatus('正在加载广告')
    let ad: Fullscreen | undefined
    try {
      const closed = (text: string) => {
        if (current.current !== ad) return
        setStatus(text)
        setReady(false)
        release()
      }
      if (rewarded) {
        ad = Taro.createRewardedVideoAd({ adUnitId: 'demo-rewarded', multiton: true })
        ad.onClose(({ isEnded }) => closed(isEnded ? '已收到奖励确认' : '视频提前关闭'))
      } else {
        ad = Taro.createInterstitialAd({ adUnitId: 'demo-interstitial' })
        ad.onClose(() => closed('插屏已关闭'))
      }
      current.current = ad
      ad.onError(({ errMsg }) => closed(errMsg))
      await ad.load()
      if (current.current !== ad) return
      setReady(true)
      setStatus(rewarded ? '激励视频已加载' : '插屏已加载')
    } catch (e) {
      if (!ad || current.current === ad) setStatus(String((e as { errMsg?: string }).errMsg ?? e))
    }
  }
  const show = async () => {
    const ad = current.current
    if (!ready || !ad) return
    setReady(false)
    try {
      await ad.show()
      if (current.current === ad) setStatus('广告展示中')
    } catch (e) {
      if (current.current === ad) setStatus(String((e as { errMsg?: string }).errMsg ?? e))
    }
  }
  const choose = (kind: 'banner' | 'custom') => {
    const enabled = Taro.canIUse(kind === 'custom' ? 'ad-custom' : 'ad.ad-type.banner')
    setAttempt(n => n + 1)
    setInline(enabled ? kind : null)
    setNotice(enabled ? '正在加载' : '当前宿主未开放此广告位')
  }
  const events = {
    onLoad: () => setNotice('广告位已加载'),
    onError: (event: { detail: { errCode: number } }) => setNotice('加载失败 ' + event.detail.errCode),
    onClose: () => { setNotice('广告位已关闭'); setInline(null) }
  }
  return <View className='api-page'>
    <View className='api-block'>
      <Text className='api-heading'>全屏广告</Text>
      <Text className='api-status'>{status}</Text>
      <Button className='api-alternate' onClick={() => load(true)}>加载激励视频</Button>
      <Button className='api-alternate' onClick={() => load(false)}>加载插屏广告</Button>
      <Button className='api-page-btn' type='primary' disabled={!ready} onClick={show}>展示已加载的广告</Button>
    </View>
    <View className='api-block'>
      <Text className='api-heading'>页面内广告</Text>
      <Button className='api-alternate' onClick={() => choose('banner')}>加载横幅</Button>
      <Button className='api-alternate' onClick={() => choose('custom')}>加载自定义广告</Button>
      <Text className='api-status'>{notice}</Text>
      {inline === 'banner' && <Ad key={attempt} unitId='demo-banner' {...events} />}
      {inline === 'custom' && <AdCustom key={attempt} unitId='demo-custom' {...events} />}
    </View>
  </View>
}
