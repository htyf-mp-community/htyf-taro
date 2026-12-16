import * as React from 'react'
import { Modal } from 'react-native'
import { QueryContext } from '../../query'
import { dispatchTouch, getWxAppEvent } from '../hooks/useClickable'
import Container from './container'
import type { EventName, PageContainerProps } from './PropsType'

type Phase = 'hidden' | 'enter' | 'open' | 'leave'

export default function PageContainer (props: PageContainerProps) {
  const layers = React.useContext(QueryContext)?.layers
  const [phase, setPhase] = React.useState<Phase>('hidden')
  const current = React.useRef<Phase>('hidden')
  const release = React.useRef<() => void>(undefined)
  const gesture = React.useRef(false)
  const latest = React.useRef(props)
  latest.current = props
  const emit = React.useCallback((name: EventName) => {
    const callback = latest.current[name]
    if (callback) dispatchTouch(callback, getWxAppEvent(undefined, latest.current, name.slice(2).toLowerCase()))
  }, [])

  const startLeave = React.useCallback((requested = false, swipe = false) => {
    const prev = current.current
    if (prev !== 'open' && prev !== 'enter') return
    gesture.current = swipe
    current.current = 'leave'
    if (requested) emit('onRequestClose')
    if (prev === 'enter') emit('onEnterCancelled')
    emit('onBeforeLeave')
    setPhase('leave')
  }, [emit])

  React.useLayoutEffect(() => () => {
    release.current?.()
    current.current = 'hidden'
  }, [layers])
  React.useLayoutEffect(() => {
    if (!props.show) return startLeave()
    if (current.current === 'hidden') {
      const unlock = layers?.claim(() => startLeave(true))
      if (layers && !unlock) return
      release.current = unlock
    } else if (current.current === 'leave') emit('onLeaveCancelled')
    else return
    gesture.current = false
    current.current = 'enter'
    emit('onBeforeEnter')
    setPhase('enter')
  }, [layers, props.show, startLeave, emit])

  const done = React.useCallback((entering: boolean) => {
    if (current.current !== (entering ? 'enter' : 'leave')) return
    if (!entering) {
      release.current?.()
      release.current = undefined
    }
    current.current = entering ? 'open' : 'hidden'
    setPhase(current.current)
    emit(entering ? 'onAfterEnter' : 'onAfterLeave')
  }, [emit])
  if (phase === 'hidden') return null
  return <Modal visible transparent animationType='none' onRequestClose={() => startLeave(true)}>
    <Container {...props} entering={phase !== 'leave'} emit={emit} done={done}
      swipe={gesture.current} onSwipe={() => startLeave(true, true)} />
  </Modal>
}
