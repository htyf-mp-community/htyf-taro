import { Canvas, Text, View } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { useEffect, useRef, useState } from 'react'
import * as echarts from 'echarts'
import { useWindowDimensions } from '../../../platform/screen'
import './echarts.scss'

type Props = {
  option?: any, width?: number, height?: number,
  onSVGInit?: (chart: echarts.ECharts) => unknown, onSkiaInit?: (chart: echarts.ECharts) => unknown
}

// zrender registers DOM touch listeners. WeChat exposes a Canvas node for
// drawing and sends touch events through the Taro component instead.
type Listeners = Record<string, Set<(event: unknown) => void>>
function canvasTarget(node, listeners: Listeners) {
  return {
    nodeName: 'CANVAS',
    get width() { return node.width },
    get height() { return node.height },
    set width(value) { node.width = value },
    set height(value) { node.height = value },
    getContext: (type: string) => node.getContext(type),
    addEventListener(type, fn) { (listeners[type] ||= new Set()).add(fn) },
    removeEventListener(type, fn) { listeners[type]?.delete(fn) }
  }
}

let sequence = 0

export default function Chart({ option, width, height = 320, onSkiaInit, onSVGInit }: Props) {
  const { width: viewport } = useWindowDimensions()
  const size = Math.min(width || viewport, viewport)
  const [id] = useState(() => 'plot-' + (++sequence))
  const [error, setError] = useState('')
  const listeners = useRef<Listeners>({})

  useEffect(() => {
    let active = true
    let chart: echarts.ECharts | undefined
    setError('')
    let cleanup: unknown
    Taro.nextTick(() => {
      if (!active) return
      Taro.createSelectorQuery().select('#' + id).fields({ node: true, size: true }).exec(([box]) => {
        if (!active) return
        const canvas = box?.node
        if (!canvas) return setError('未找到 Canvas 2D 画布')
        try {
          echarts.setPlatformAPI({
            createCanvas: () => Taro.createOffscreenCanvas({ type: '2d', width: 1, height: 1 }) as any,
            loadImage(src, onload, onerror) {
              const image = canvas.createImage()
              image.onload = onload
              image.onerror = onerror
              image.src = src
              return image
            }
          })
          const target = canvasTarget(canvas, listeners.current)
          chart = echarts.init(target as unknown as HTMLCanvasElement, 'light', {
            renderer: 'canvas', width: box.width, height: box.height, devicePixelRatio: Taro.getWindowInfo().pixelRatio
          })
          if (option) chart.setOption(option)
          cleanup = (onSkiaInit || onSVGInit)?.(chart)
        } catch (err) {
          console.error('Canvas chart', err)
          setError(String(err))
        }
      })
    })
    return () => {
      active = false
      if (typeof cleanup === 'function') cleanup()
      chart?.dispose()
      listeners.current = {}
    }
  }, [option, size, height])

  function touch(type: string, event) {
    const point = event.changedTouches?.[0] || event.touches?.[0]
    if (!point) return
    const local = p => ({ ...p, offsetX: p.x, offsetY: p.y })
    const data = {
      type, zrX: point.x, zrY: point.y,
      touches: event.touches.map(local), changedTouches: event.changedTouches.map(local),
      preventDefault: () => event.preventDefault?.(), stopPropagation: () => event.stopPropagation?.()
    }
    listeners.current[type]?.forEach(fn => fn(data))
  }

  return <View className='charts-container'>
    <Text className='charts-label'>微信 Canvas 2D</Text>
    {!!error && <Text>{error}</Text>}
    <Canvas id={id} type='2d' style={{ width: size + 'px', height: height + 'px' }}
      onTouchStart={e => touch('touchstart', e)}
      onTouchMove={e => touch('touchmove', e)}
      onTouchEnd={e => touch('touchend', e)}
      onTouchCancel={e => touch('touchend', e)} />
  </View>
}
