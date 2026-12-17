import { useEffect, useRef, useState } from 'react'
import Taro from '@tarojs/taro'
import { Text, View } from '@tarojs/components'
import { Action, Actions, confirmAction, Field, Hint, https, Listen } from './shared'
import { recent } from './history'
import './index.scss'

export function System() {
  const [name, setName] = useState('getWindowInfo')
  return <>
    <Field label='检测接口、组件或属性' value={name} change={setName} />
    <Actions items={{
      canIUse: () => Taro.canIUse(name.trim()),
      getEnv: () => Taro.getEnv(),
      getApp: () => Object.keys(Taro.getApp() || {}),
      getTabBar: () => ({ custom: !!Taro.getTabBar(Taro.getCurrentInstance().page) }),
      getAccountInfoSync: () => Taro.getAccountInfoSync(),
      getLaunchOptionsSync: () => {
        const { scene, path, query } = Taro.getLaunchOptionsSync()
        return { scene, path, queryKeys: Object.keys(query || {}) }
      },
      getDeviceInfo: () => Taro.getDeviceInfo(),
      getWindowInfo: () => Taro.getWindowInfo(),
      getSystemInfoAsync: () => Taro.getSystemInfoAsync({}),
      getSystemSetting: () => Taro.getSystemSetting(),
      getExtConfig: async () => Object.keys((await Taro.getExtConfig({})).extConfig || {}),
      getExtConfigSync: () => Object.keys(Taro.getExtConfigSync() || {}),
      getPerformance: () => Taro.getPerformance().getEntries().slice(-4)
    }} />
  </>
}

export function Events() {
  return <>
    <Hint>下拉刷新、转动设备或切换底部「接口」「组件」后查看最近事件。异常只记录事件名。</Hint>
    <Text className='demo-output'>{recent()}</Text>
    <Listen name='AppHide' on={Taro.onAppHide} off={Taro.offAppHide} />
    <Listen name='Error' on={Taro.onError} off={Taro.offError} />
    <Listen name='UnhandledRejection' on={Taro.onUnhandledRejection} off={Taro.offUnhandledRejection} />
    <Listen name='PageNotFound' on={Taro.onPageNotFound} off={Taro.offPageNotFound} />
    <Listen name='ThemeChange' on={Taro.onThemeChange} off={Taro.offThemeChange} />
    <Listen name='MemoryWarning' on={Taro.onMemoryWarning} off={Taro.offMemoryWarning} />
  </>
}

export function Navigation() {
  return <Actions items={{
    '开启返回提醒': () => Taro.enableAlertBeforeUnload({ message: '离开当前示例？' }),
    '关闭返回提醒': () => Taro.disableAlertBeforeUnload({}),
    hideHomeButton: () => Taro.hideHomeButton({}),
    updateShareMenu: () => Taro.updateShareMenu({ withShareTicket: true }),
    '显示提示 5 秒': () => Taro.showToast({ title: '点击隐藏提示', duration: 5000, icon: 'none' }),
    hideToast: () => Taro.hideToast({}),
    nextTick: () => new Promise(resolve => Taro.nextTick(() => resolve('下一次渲染完成'))),
    '按当前设计宽度换算 100px': () => {
      Taro.initPxTransform({ designWidth: 750, deviceRatio: { 640: 1.17, 750: 1, 375: 2, 828: 0.905 } })
      return Taro.pxTransform(100)
    },
    '退出小程序': async () => await confirmAction('将关闭当前小程序。') ? Taro.exitMiniProgram({}) : '已取消'
  }} />
}

export function Nodes() {
  const [resource, setResource] = useState('')
  const [font, setFont] = useState('')
  const [animation, animate] = useState<ReturnType<Taro.Animation['export']>>()
  const [visibility, setVisibility] = useState('')
  const [dimensions, setDimensions] = useState('')
  const intersection = useRef<Taro.IntersectionObserver | null>(null)
  const media = useRef<Taro.MediaQueryObserver | null>(null)
  function disconnect() {
    intersection.current?.disconnect()
    media.current?.disconnect()
  }
  useEffect(() => disconnect, [])
  return <>
    <View id='demo-box' className='demo-card' animation={animation}>
      <Text style={{ fontFamily: font || undefined }}>观察目标 · Taro Playground</Text>
    </View>
    {!!visibility && <Text className='demo-output'>{visibility}</Text>}
    {!!dimensions && <Text className='demo-output'>{dimensions}</Text>}
    <Actions items={{
      createAnimation: () => {
        const a = Taro.createAnimation({ duration: 350 })
        a.translateX(36).opacity(0.4).step().translateX(0).opacity(1).step()
        animate(a.export())
      },
      createSelectorQuery: () => new Promise(resolve =>
        Taro.createSelectorQuery().select('#demo-box').boundingClientRect().exec(resolve)),
      createIntersectionObserver: () => {
        intersection.current?.disconnect()
        const observer = Taro.createIntersectionObserver(Taro.getCurrentInstance().page || {})
        intersection.current = observer
        observer.relativeToViewport().observe('#demo-box', res => setVisibility('可见比例 ' + (res.intersectionRatio ?? 0).toFixed(2)))
      },
      createMediaQueryObserver: () => {
        media.current?.disconnect()
        const observer = Taro.createMediaQueryObserver()
        media.current = observer
        observer.observe({ minWidth: 375 } as Taro.MediaQueryObserver.descriptor, res => setDimensions('宽度 ≥ 375 · ' + res.matches))
      },
      '停止观察': disconnect
    }} />
    <Field label='图片或字体 HTTPS 地址' value={resource} change={setResource} />
    <Actions items={{
      '预加载图片': () => Taro.preloadAssets({ data: [{ type: 'image', src: https(resource) }] }),
      '加载并应用字体': async () => {
        const result = await Taro.loadFontFace({ family: 'Playground', source: 'url("' + https(resource) + '")' })
        setFont('Playground')
        return result
      }
    }} />
  </>
}

export function Storage() {
  const kvList = [{ key: 'playground:batch-demo:first', value: '红糖' }, { key: 'playground:batch-demo:second', value: 42 }]
  const keyList = kvList.map(item => item.key)
  async function clear(sync: boolean) {
    const { keys } = Taro.getStorageInfoSync()
    if (keys.some(key => !keyList.includes(key))) return '发现其他缓存，为保护数据已跳过全量清理。可单独移除示例键。'
    if (!await confirmAction('将清空本小程序的示例缓存。')) return '已取消'
    if (Taro.getStorageInfoSync().keys.some(key => !keyList.includes(key))) return '缓存已变化，已取消'
    return sync ? Taro.clearStorageSync() : Taro.clearStorage({})
  }
  return <>
    <Hint>写入「红糖」和数字 42，切换同步或异步方式读取。</Hint>
    <Actions items={{
      batchSetStorage: () => Taro.batchSetStorage({ kvList }),
      batchGetStorage: () => Taro.batchGetStorage({ keyList }),
      batchSetStorageSync: () => Taro.batchSetStorageSync(kvList),
      batchGetStorageSync: () => Taro.batchGetStorageSync(keyList),
      getStorageInfoSync: () => Taro.getStorageInfoSync(),
      '移除示例键': () => keyList.forEach(key => Taro.removeStorageSync(key)),
      clearStorage: () => clear(false),
      clearStorageSync: () => clear(true)
    }} />
  </>
}

export function Binary() {
  const [base64, setBase64] = useState('VGFybw==')
  const url = useRef('')
  function revoke() {
    if (url.current) Taro.revokeBufferURL(url.current)
    url.current = ''
  }
  useEffect(() => revoke, [])
  return <>
    <Field label='Base64 文本' value={base64} change={setBase64} />
    <Actions items={{
      base64ToArrayBuffer: () => Taro.base64ToArrayBuffer(base64),
      '编码 Taro 四个字节': () => {
        const value = Taro.arrayBufferToBase64(new Uint8Array([84, 97, 114, 111]).buffer)
        setBase64(value)
        return value
      },
      getRandomValues: async () => (await Taro.getRandomValues({ length: 8 })).randomValues,
      createBufferURL: () => {
        revoke()
        url.current = Taro.createBufferURL(Taro.base64ToArrayBuffer(base64))
        return url.current
      },
      revokeBufferURL: revoke
    }} />
  </>
}
