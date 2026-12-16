import { useCallback, useEffect, useRef, useState } from 'react'
import Taro, { useDidHide } from '@tarojs/taro'
import { Button, View } from '@tarojs/components'

export default function WorkerPanel () {
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const owner = useRef<Taro.Worker | null>(null)
  const generation = useRef(0)
  const release = useCallback(() => {
    generation.current++
    owner.current?.terminate()
    owner.current = null
  }, [])
  const finish = (message: string) => {
    release()
    setBusy(false)
    setStatus(message)
  }
  useEffect(() => release, [release])
  useDidHide(() => { if (busy) finish('已取消计算') })

  function start () {
    const token = ++generation.current
    setBusy(true)
    setStatus('正在加载 Worker 分包')
    const failed = () => { if (token === generation.current) finish('Worker 分包加载失败') }
    try {
      const task = Taro.preDownloadSubpackage({
        packageType: 'workers',
        fail: failed,
        success () {
          if (token !== generation.current) return
          try {
            const worker = Taro.createWorker('workers/count.js')
            owner.current = worker
            worker.onProcessKilled(() => { if (token === generation.current) finish('计算线程已释放，可以重试') })
            worker.onMessage(({ message }) => {
              if (token !== generation.current) return
              finish(message.limit + ' 以内有 ' + message.count + ' 个质数，最大的是 ' + message.last)
            })
            setStatus('正在后台计算质数')
            worker.postMessage({ limit: 1000000 })
          } catch { finish('无法启动计算线程') }
        }
      })
      task.onProgressUpdate(({ progress }) => {
        if (token === generation.current) setStatus('分包加载进度 ' + progress + '%')
      })
    } catch { failed() }
  }

  return <View>
    <Button type='primary' className='api-page-btn' onClick={() => busy ? finish('已取消计算') : start()}>
      {busy ? '取消计算' : '用 Worker 计算质数'}
    </Button>
    {!!status && <View>{status}</View>}
  </View>
}
