import FocusedDemo from '../../../../demos/FocusedDemo'
import { useEffect, useState } from 'react'
import Taro, { useRouter } from '@tarojs/taro'
import { View, Button } from '@tarojs/components'
import WorkerPanel from './WorkerPanel'
import JSONTree from '../../../../components/jsontree'
import './index.scss'

// UpdateManager has no off* methods. Keep one set of callbacks per manager
// and retain React subscribers only while their pages are mounted.
const updates = new WeakMap<Taro.UpdateManager, ReturnType<typeof observe>>()
function observe (manager: Taro.UpdateManager) {
  const listeners = new Set<(value: string) => void>()
  const state = { message: '正在检查版本', listeners }
  const publish = (message: string) => {
    state.message = message
    listeners.forEach(fn => fn(message))
  }
  manager.onCheckForUpdate(({ hasUpdate }) => publish(hasUpdate ? '正在准备新版本' : '已经是最新版本'))
  manager.onUpdateReady(() => publish('新版本已就绪'))
  manager.onUpdateFailed(({ errMsg }) => publish(errMsg))
  return state
}

/**
 * 基础-系统
 * @returns 
 */
const Index = () => {
  const { focus } = useRouter().params
  const [info, setInfo] = useState<unknown>({});
  const [manager, setManager] = useState<Taro.UpdateManager>()
  const [version, setVersion] = useState('')
  useEffect(() => {
    if (!manager) return
    const state = updates.get(manager) ?? observe(manager)
    updates.set(manager, state)
    setVersion(state.message)
    state.listeners.add(setVersion)
    return () => { state.listeners.delete(setVersion) }
  }, [manager])
  const readAgent = async () => {
    try {
      const { userAgent } = await Taro.getRendererUserAgent()
      setInfo({ userAgent })
    } catch (error) { setInfo(error) }
  }
  const readUpdate = () => {
    if (Taro.canIUse('getUpdateManager')) setManager(Taro.getUpdateManager())
    else setVersion('当前应用未开放在线更新')
  }
  const readData = async () => {
    try {
      const start = Date.now()
      const compact = Taro.canIUse('getExptInfoSync')
        ? Taro.getExptInfoSync(['compact']).compact : undefined
      const result = Taro.canIUse('getCommonConfig.object.mode.0')
        ? await Taro.getCommonConfig({ mode: 0, keys: ['catalog_message'] }) : undefined
      const config = result && JSON.parse(result.conf)
      const elapsed = Date.now() - start
      const event = Taro.canIUse('reportEvent')
      const performance = Taro.canIUse('reportPerformance')
      if (event) Taro.reportEvent('catalog_open', { compact: !!compact })
      if (performance) Taro.reportPerformance(1101, elapsed, ['catalog'])
      setInfo({ compact, config: config ?? '未接入通用配置', elapsed, event, performance })
    } catch (error) {
      setInfo(error)
    }
  }
  const writeDiagnostics = () => {
    const local = Taro.canIUse('getLogManager')
    const realtime = Taro.canIUse('getRealtimeLogManager')
    if (local) Taro.getLogManager().info('Playground · 系统', { action: 'check' })
    if (realtime) {
      const logger = Taro.getRealtimeLogManager()
      logger.setFilterMsg('playground')
      logger.info('系统页日志测试', { action: 'check' })
    }
    setInfo({ local, realtime })
  }
  const toggleDebug = async () => {
    try {
      if (!Taro.canIUse('setEnableDebug')) return setInfo({ enableDebug: '当前宿主未接入调试面板' })
      const enableDebug = !Taro.getAppBaseInfo().enableDebug
      await Taro.setEnableDebug({ enableDebug })
      setInfo({ enableDebug: Taro.getAppBaseInfo().enableDebug })
    } catch (error) {
      setInfo(error)
    }
  }
  if (focus === 'worker') return <FocusedDemo focus={focus}><WorkerPanel /></FocusedDemo>
  return (
    <View className='api-page'>
      <Button
        className='api-page-btn'
        type='primary'
        onClick={() => {
          Taro.getSystemInfo({
            success: res => {
              setInfo(res);
            }
          })
        }}
      >
        getSystemInfo
      </Button>
      <Button
        className='api-page-btn'
        type='primary'
        onClick={() => {
          const res = Taro.getSystemInfoSync()
          setInfo(res);
        }}
      >
        getSystemInfoSync
      </Button>
      <Button className='api-page-btn' type='primary' onClick={() => {
        const { platform, taroVersion, designWidth } = Taro.getAppInfo()
        setInfo({ platform, taroVersion, designWidth: typeof designWidth === 'function' ? '动态宽度' : designWidth })
      }}>查看 Taro 编译信息</Button>
      {Taro.canIUse('createWorker') && <WorkerPanel />}
      {Taro.canIUse('getRendererUserAgent') && <Button className='api-page-btn' type='primary'
        onClick={readAgent}>查看 WebView 用户代理</Button>}
      <Button className='api-page-btn' type='primary' onClick={writeDiagnostics}>写入测试日志</Button>
      <Button className='api-page-btn' type='primary' onClick={toggleDebug}>切换调试面板</Button>
      <Button className='api-page-btn' type='primary' onClick={readData}>读取配置并上报示例事件</Button>
      <Button className='api-page-btn' type='primary' onClick={readUpdate}>查看版本更新</Button>
      {version && <View>{version}</View>}
      {version === '新版本已就绪' && <Button className='api-page-btn' type='primary'
        onClick={() => manager?.applyUpdate()}>重启并使用新版本</Button>}
      <Button
        className='api-page-btn'
        type='primary'
        onClick={() => setInfo({})}
      >
        clear
      </Button>
      <JSONTree data={info} />
    </View>
  );
}

export default Index;
