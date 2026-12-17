import { useEffect, useRef } from 'react'
import Taro, { useDidHide, useDidShow, usePullDownRefresh } from '@tarojs/taro'

function refreshError() {
  void Taro.showToast({ title: '刷新失败，请重试', icon: 'none' })
}

/** 按钮和手势共用页面的下拉回调，每次只允许一个刷新任务。 */
export function useDemoRefresh(update?: () => void) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const visible = useRef(true)
  const interrupted = useRef(false)

  function clear() {
    if (timer.current !== undefined) clearTimeout(timer.current)
    timer.current = undefined
  }

  function stop() {
    clear()
    if (visible.current) return Promise.resolve(Taro.stopPullDownRefresh()).catch(refreshError)
  }

  usePullDownRefresh(() => {
    if (!visible.current || timer.current !== undefined) return
    timer.current = setTimeout(() => {
      stop()
      update?.()
    }, 1200)
  })

  useDidHide(() => {
    visible.current = false
    // stopPullDownRefresh 作用于当前页，切页后不能停止下一页的刷新。
    if (timer.current !== undefined) {
      interrupted.current = true
      clear()
    }
  })
  useDidShow(() => {
    visible.current = true
    if (interrupted.current) {
      interrupted.current = false
      stop()
    }
  })
  useEffect(() => {
    visible.current = true
    return () => {
      visible.current = false
      clear()
    }
  }, [])

  function start() {
    if (visible.current && timer.current === undefined) return Taro.startPullDownRefresh().catch(refreshError)
  }
  return { start, stop }
}
