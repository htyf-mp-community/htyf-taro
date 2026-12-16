import * as React from 'react'
import { Text } from 'react-native'
import { QueryContext } from '../../query'
import View from '../View'

type Content = Map<string, React.ReactNode[]>
type Projection = { slots: Content, owner: Projection | null }
const Parent = React.createContext<Projection | null>(null)
type Props = React.PropsWithChildren<{ name?: string }>

// Taro's named slot supplies a view, retaining its layout, events and id.
export function Slot ({ name, varName, ...props }: React.ComponentProps<typeof View> & Props & { varName?: string }) {
  return <View {...props} />
}

function collect (children: React.ReactNode, slots: Content, prefix = '') {
  React.Children.toArray(children).forEach((child, index) => {
    const element = React.isValidElement<Props & { slot?: string }>(child) ? child : null
    const key = prefix + (element?.key == null ? index : '$' + element.key)
    if (element?.type === React.Fragment) {
      collect(element.props.children, slots, key + '/')
      return
    }
    const name = String((element?.type === Slot ? element.props.name : element?.props.slot) ?? '')
    const list = slots.get(name) ?? []
    // Preserve user keys across reorders and give unkeyed children stable sibling keys.
    list.push(<React.Fragment key={key}>{
      typeof child === 'string' || typeof child === 'number' ? <Text>{child}</Text> : child
    }</React.Fragment>)
    slots.set(name, list)
  })
}

export function NativeSlot ({ name, children }: Props) {
  const parent = React.useContext(Parent)
  const value = parent?.slots.get(String(name ?? ''))
  if (!parent || !value) return <>{children}</>
  // Projected children belong to the calling component. In particular an outlet
  // forwarded through a nested component must not recursively read itself.
  return <Parent.Provider value={parent.owner}>{value}</Parent.Provider>
}

type NativeProps = React.PropsWithChildren<{ __htyfTag: string, props?: Record<string, unknown> }>

// Babel rewrites intrinsic custom JSX tags. Lookup happens inside the page,
// so one imported subtree can use different registrations in different pages.
export function NativeComponent ({ __htyfTag, children, props, ...attrs }: NativeProps) {
  const scope = React.useContext(QueryContext)
  const owner = React.useContext(Parent)
  const load = scope?.nativeComponents?.get(__htyfTag)
  const deferred = scope?.asyncComponents?.get(__htyfTag)
  const source = deferred?.source
  const resolved = source?.current
  const [, refresh] = React.useReducer(n => n + 1, 0)
  React.useEffect(() => {
    if (!source || resolved !== undefined) return
    let mounted = true
    void source.start().then(() => { if (mounted) refresh() }, () => { /* retain the placeholder */ })
    return () => { mounted = false }
  }, [source, resolved])
  const projection = React.useMemo(() => {
    const slots: Content = new Map()
    if (load || deferred) collect(children, slots)
    return { slots, owner }
  }, [load, deferred, owner, children])
  if (!load && !deferred) return React.createElement<Record<string, unknown>>(__htyfTag,
    props === undefined ? attrs : { ...attrs, props }, children)
  const module: any = deferred
    ? resolved ?? scope?.nativeComponents?.get(deferred.placeholder)?.() ??
        (deferred.placeholder === 'text' ? Text : View)
    : load!()
  const Component = module?.default ?? module
  return <Parent.Provider value={projection}>
    <Component {...props} {...attrs} />
  </Parent.Provider>
}
