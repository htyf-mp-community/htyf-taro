import * as React from 'react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AppState } from 'react-native'
import View from '../View'
import { dispatchTouch, getWxAppEvent } from '../hooks/useClickable'

type Format = 'banner' | 'grid' | 'video' | 'custom'
type Failure = { errCode: number, errMsg: string }
type HostProps = {
  unitId: string
  format: Format
  adTheme?: 'black' | 'white'
  onLoad(): void
  onClose(): void
  onError(error: Failure): void
}
type Client = {
  miniProgramInlineAd?: React.ComponentType<HostProps>
  taro?: { canIUse(schema: string): boolean }
}
type Event<T> = Omit<ReturnType<typeof getWxAppEvent>, 'detail'> & { detail: T }
type Props = React.ComponentPropsWithoutRef<typeof View> & {
  unitId: string
  adIntervals?: number
  adType?: Exclude<Format, 'custom'>
  adTheme?: 'white' | 'black'
  onLoad?: (event: Event<{}>) => void
  onClose?: (event: Event<{}>) => void
  onError?: (event: Event<Failure>) => void
}

// Remount for a new creative. Previous native callbacks must not be delivered
// to a new unit even when React reuses the containing page and its handlers.
function Creative ({ props, format, close }: { props: Props, format: Format, close(): void }) {
  const client = (globalThis as { __DGZ_GLOBAL_CURRENT_MP_CLIENT__?: Client }).__DGZ_GLOBAL_CURRENT_MP_CLIENT__
  const Host = client?.miniProgramInlineAd
  const schema = format === 'custom' ? 'ad-custom' : 'ad.ad-type.' + format
  const supported = !!Host && !!client?.taro?.canIUse(schema)
  const current = useRef(props)
  current.current = props
  const active = useRef(true)
  const done = useRef(false)
  const loaded = useRef(false)
  useLayoutEffect(() => {
    active.current = true
    return () => { active.current = false }
  }, [])
  const invalid = typeof props.unitId !== 'string' || !props.unitId.trim()
  const emit = (name: 'load' | 'error' | 'close', detail: Failure | {} = {}) => {
    if (!active.current || done.current) return
    const target = current.current
    const callback = name === 'load' ? target.onLoad : name === 'error' ? target.onError : target.onClose
    if (name === 'load') {
      if (loaded.current) return
      loaded.current = true
    } else {
      done.current = true
      if (name === 'close') close()
    }
    if (callback) dispatchTouch(callback, { ...getWxAppEvent(undefined, target, name), detail })
  }
  useEffect(() => {
    if (invalid) emit('error', { errCode: 1002, errMsg: 'ad:fail invalid unitId' })
    else if (!supported) emit('error', { errCode: 1004, errMsg: 'ad:fail not supported' })
  }, [invalid, supported])
  if (!Host || !supported || invalid) return null
  return <Host unitId={props.unitId} format={format} adTheme={props.adTheme}
    onLoad={() => emit('load')} onClose={() => emit('close')} onError={error => emit('error', error)} />
}

function Slot ({ props, format }: { props: Props, format: Format }) {
  const { unitId, adIntervals, adType, adTheme, onLoad, onClose, onError, ...view } = props
  const [closed, setClosed] = useState(false)
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    if (closed || !adIntervals || !Number.isFinite(adIntervals) || adIntervals < 30 || adIntervals > 2147483) return
    if (format !== 'banner' && format !== 'custom') return
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') setRevision(n => n + 1)
    }, adIntervals * 1000)
    return () => clearInterval(timer)
  }, [adIntervals, format, closed])
  if (closed) return null
  return <View {...view}>
    <Creative key={revision} props={props} format={format} close={() => setClosed(true)} />
  </View>
}

export function Ad (props: Props) {
  const format = props.adType ?? 'banner'
  return <Slot key={format + ':' + props.unitId} props={props} format={format} />
}

export function AdCustom (props: Omit<Props, 'adType' | 'adTheme'>) {
  return <Slot key={props.unitId} props={props} format='custom' />
}
