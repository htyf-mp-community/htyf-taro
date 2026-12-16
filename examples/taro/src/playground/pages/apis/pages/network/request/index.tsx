import Taro from '@tarojs/taro'
import { View, Button, Input, Text } from '@tarojs/components'
import { useRef, useState } from 'react'
import JSONTree from '../../../../components/jsontree'

import './index.scss'

export default function RequestPage () {
  const [data, setData] = useState<unknown>({})
  const [value, setValue] = useState('')
  const [message, show] = useState('')
  const [busy, setBusy] = useState(false)
  const rule = useRef<{ id: string, url: string } | null>(null)
  const supported = Taro.canIUse('createCacheManager')

  async function request (action: 'network' | 'refresh' | 'cached' | 'clear') {
    const url = value.trim()
    if (!url || busy) return
    setBusy(true)
    setData({})
    let manager: Taro.CacheManager | undefined
    function read (event: Taro.CacheManager.RequestEvent) {
      const saved = manager?.match(event)
      return saved?.data ? Promise.resolve(saved.data) : Promise.reject({ errMsg: '暂无缓存，请先更新' })
    }
    try {
      if (action !== 'network') {
        if (!/^https:\/\/[^/?#]+\/[^#]*$/i.test(url)) {
          show('请输入包含路径的 HTTPS 地址')
          return
        }
        manager = Taro.createCacheManager({ mode: 'none', extra: { apiList: [] } })
        if (manager.mode !== 'none') {
          show('当前小程序已有其他缓存策略')
          return
        }
        if (rule.current?.url !== url) {
          if (rule.current) manager.deleteRule(rule.current.id)
          rule.current = { url, id: manager.addRule('GET ' + url) }
        }
        if (action === 'clear') {
          manager.deleteRule(rule.current.id)
          rule.current = null
          show('已删除当前规则和对应缓存')
          return
        }
        if (action === 'cached') {
          manager.on('request', read)
          manager.start()
        } else manager.stop()
      }
      const result = await Taro.request({ url, method: 'GET' })
      show(result.fromCache ? '来自本地缓存' : '来自网络')
      setData(result.data)
    } catch (error) {
      show((error as { errMsg?: string })?.errMsg || '请求失败')
    } finally {
      if (manager && action === 'cached' && manager.mode === 'none') {
        manager.off('request', read)
        manager.stop()
      }
      setBusy(false)
    }
  }

  return (
    <View className='api-page'>
      <View className='api-page-btns'>
        <Input className='url-input' disabled={busy} onInput={e => setValue(e.detail.value)} placeholder='输入请求地址' />
        <Button type='primary' disabled={busy} onClick={() => request('network')} className='api-page-btns-btn1'>Taro.request</Button>
        {supported && (
          <View>
            <Text>请使用公开的 HTTPS 测试地址。更新后可以断网读取同一地址。</Text>
            <Button disabled={busy || !value} onClick={() => request('refresh')}>请求并更新缓存</Button>
            <Button disabled={busy || !value} onClick={() => request('cached')}>仅读取请求缓存</Button>
            <Button disabled={busy || !value} onClick={() => request('clear')}>清除当前请求缓存</Button>
          </View>
        )}
        <Text>{message}</Text>
      </View>
      <JSONTree data={data} />
    </View>
  )
}
