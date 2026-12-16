import { createContext, useContext, useEffect, useRef, type ReactNode } from 'react'
import { Dimensions, type ViewStyle } from 'react-native'
import { parseStyles } from '../../utils'

export interface PageAppearance {
  backgroundColor?: string
  backgroundColorTop?: string
  backgroundColorBottom?: string
  backgroundTextStyle?: 'dark' | 'light'
  rootStyle?: ViewStyle
  scrollEnabled?: boolean
}

export interface PageMetaHost {
  appearance(value: PageAppearance): void
  listen(callback: (type: 'scroll' | 'resize', detail: object) => void): () => void
  scroll(top: number, duration: number, done: () => void): () => void
}

export const PageMetaContext = createContext<PageMetaHost | null>(null)

interface Props {
  children?: ReactNode
  id?: string
  backgroundColor?: string
  backgroundColorTop?: string
  backgroundColorBottom?: string
  backgroundTextStyle?: string
  rootBackgroundColor?: string
  pageStyle?: string
  scrollTop?: string | number
  scrollDuration?: number
  onScroll?: (event: any) => void
  onResize?: (event: any) => void
  onScrollDone?: (event: any) => void
}

function pixels (value: string | number | undefined, width: number) {
  const match = /^(-?\d+(?:\.\d+)?)(r?px)?$/.exec(String(value ?? '').trim())
  if (match) return Number(match[1]) * (match[2] === 'rpx' ? width / 750 : 1)
}

function appearance (props: Props, width: number): PageAppearance {
  const style = parseStyles(props.pageStyle)
  const rootStyle: ViewStyle = {}
  const backgroundColor = style.backgroundColor ?? props.rootBackgroundColor
  if (backgroundColor) rootStyle.backgroundColor = backgroundColor
  for (const field of ['padding', 'paddingTop', 'paddingBottom', 'paddingLeft', 'paddingRight',
    'margin', 'marginTop', 'marginBottom', 'marginLeft', 'marginRight', 'height', 'minHeight', 'maxHeight'] as const) {
    const value = pixels(style[field], width)
    if (value !== undefined) rootStyle[field] = value
    else if (/^\d+(?:\.\d+)?%$/.test(style[field])) rootStyle[field] = style[field] as `${number}%`
  }
  const text = props.backgroundTextStyle
  return {
    backgroundColor: props.backgroundColor,
    backgroundColorTop: props.backgroundColorTop,
    backgroundColorBottom: props.backgroundColorBottom,
    backgroundTextStyle: text === 'light' || text === 'dark' ? text : undefined,
    rootStyle,
    scrollEnabled: (style.overflowY ?? style.overflow) !== 'hidden'
  }
}

export default function PageMeta (props: Props) {
  const host = useContext(PageMetaContext)
  const latest = useRef(props)
  latest.current = props
  function emit (type: 'resize' | 'scroll' | 'scrolldone', detail: object) {
    const { id = '', onResize, onScroll, onScrollDone } = latest.current
    const callback = type === 'resize' ? onResize : type === 'scroll' ? onScroll : onScrollDone
    const target = { id, dataset: {} }
    callback?.({ type, detail, target, currentTarget: target, timeStamp: Date.now() })
  }
  useEffect(() => {
    if (!host) return
    const unsubscribe = host.listen((type, detail) => {
      if (type === 'resize') host.appearance(appearance(latest.current, Dimensions.get('window').width))
      emit(type, detail)
    })
    return () => {
      unsubscribe()
      host.appearance({})
    }
  }, [host])
  useEffect(() => {
    host?.appearance(appearance(latest.current, Dimensions.get('window').width))
  }, [host, props.backgroundColor, props.backgroundColorTop, props.backgroundColorBottom,
    props.backgroundTextStyle, props.rootBackgroundColor, props.pageStyle])
  useEffect(() => {
    if (!host) return
    const top = pixels(props.scrollTop, Dimensions.get('window').width)
    if (top === undefined) return
    return host.scroll(Math.max(0, top), latest.current.scrollDuration ?? 300, () => emit('scrolldone', {}))
  }, [host, props.scrollTop])
  return <>{props.children}</>
}
