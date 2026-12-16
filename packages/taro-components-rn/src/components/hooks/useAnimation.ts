import { useEffect, useRef, useState } from 'react'
import { StyleSheet } from 'react-native'

import { type Frame, prepareStep, type Step } from './animation'
import { getWxAppEvent } from './useClickable'

export type AnimationProps = {
  animation?: { actions?: object[] }
  onTransitionEnd?: (event: ReturnType<typeof getWxAppEvent>) => void
}

// Only start a clock for a new export. Layout and event-handler updates must
// neither restart the current step nor close over an obsolete listener.
export function useAnimation<P extends AnimationProps & { style?: any, id?: string }> (props: P) {
  const latest = useRef(props)
  latest.current = props
  const frame = useRef<Frame | null>(null)
  const [style, setStyle] = useState<object>()
  const actions = props.animation?.actions as Step[] | undefined
  useEffect(() => {
    if (!Array.isArray(actions) || !actions.length) {
      if (frame.current) {
        frame.current = null
        setStyle(undefined)
      }
      return
    }
    let active = true
    let index = 0
    let handle: number
    let delay: ReturnType<typeof setTimeout> | undefined
    function next () {
      if (!active || !actions || index >= actions.length) return
      const step = actions[index++]
      if (!Array.isArray(step?.animates) || !step.option) return
      const start = frame.current ?? { values: {}, transforms: new Map() }
      const interpolate = prepareStep(step, StyleSheet.flatten(latest.current.style) ?? {}, start)
      const duration = Number.isFinite(step.option.duration) ? Math.max(0, step.option.duration) : 0
      const play = () => {
        const began = Date.now()
        const tick = () => {
          if (!active) return
          const t = duration ? Math.min(1, Math.max(0, (Date.now() - began) / duration)) : 1
          const result = interpolate(t)
          frame.current = result.frame
          setStyle(result.style)
          if (t < 1) {
            handle = requestAnimationFrame(tick)
          } else {
            if (index < actions.length) handle = requestAnimationFrame(next)
            latest.current.onTransitionEnd?.(getWxAppEvent(undefined, latest.current, 'transitionend'))
          }
        }
        handle = requestAnimationFrame(tick)
      }
      if (step.option.delay > 0) delay = setTimeout(play, step.option.delay)
      else play()
    }
    next()
    return () => {
      active = false
      if (handle != null) cancelAnimationFrame(handle)
      if (delay != null) clearTimeout(delay)
    }
  }, [actions])
  if (!props.animation && !props.onTransitionEnd && !style) return props
  const { animation, onTransitionEnd, ...rest } = props
  return { ...rest, style: style ? [props.style, style] : props.style }
}
