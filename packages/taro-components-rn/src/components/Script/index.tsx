import * as React from 'react'
import { Dimensions } from 'react-native'
import { datasetOf, QueryContext } from '../../query'
import { getWxAppEvent } from '../hooks/useClickable'
import { classNames, ScriptPage, type Factory } from './page'
import { scriptStyle } from './style'

type Props = Record<string, any>
type Scripts = { factories: Factory[], sheets: Props[], children: (...modules: any[]) => React.ReactNode }
type Host = { page: ScriptPage, sheet: Props, element: React.ReactElement<Props> }
const eventTypes = { onClick: 'tap', onLongPress: 'longpress', onTouchStart: 'touchstart',
  onTouchMove: 'touchmove', onTouchEnd: 'touchend', onTouchCancel: 'touchcancel' }

function ScriptNode ({ page, element, sheet }: Host) {
  const { __wxsClass, __wxsEvents, children, ...props } = element.props
  const [, update] = React.useReducer(n => n + 1, 0)
  const model = React.useMemo(() => {
    const data = {
      props,
      base: classNames(__wxsClass),
      replace: false,
      added: new Set<string>(),
      removed: new Set<string>(),
      style: {} as Props
    }
    const node = {
      get id () { return data.props.id },
      names: () => Array.from(new Set([...(data.replace ? [] : data.base.filter(x => !data.removed.has(x))), ...data.added])),
      dataset: () => datasetOf(data.props),
      style (value: unknown) {
        const patch = scriptStyle(value, Dimensions.get('window').width)
        for (const [key, val] of Object.entries(patch)) {
          if (val == null || val === '') delete data.style[key]
          else data.style[key] = val
        }
        update()
      },
      classes (values: string[], change: 'add' | 'remove' | 'replace') {
        if (change === 'replace') {
          data.replace = true
          data.added.clear()
          data.removed.clear()
        }
        for (const name of values) {
          if (change === 'remove') { data.added.delete(name); data.removed.add(name) }
          else { data.removed.delete(name); data.added.add(name) }
        }
        update()
      },
      trigger (name: string, detail: unknown) {
        if (!/^[a-zA-Z]\w*$/.test(name)) return
        const handler = data.props['on' + name[0].toUpperCase() + name.slice(1)]
        if (typeof handler === 'function') {
          const target = { id: node.id, dataset: node.dataset() }
          handler({ type: name, detail, target, currentTarget: target, timeStamp: Date.now() })
        }
      }
    }
    return { node, data, api: page.descriptor(node) }
  }, [page])
  const { data, node, api } = model
  React.useLayoutEffect(() => page.register(node, api), [page, node, api])
  data.base = classNames(__wxsClass)
  data.props = props
  const names = node.names()
  const style = [...names.map(name => sheet[name]), props.style, { ...data.style }]
  const attributes = { ...props, className: names.join(' '), style }
  for (const name of __wxsEvents.split(' ')) {
    const fn = props[name]
    if (!name || typeof fn !== 'function') continue
    attributes[name] = (raw: any) => {
      const event = raw?.nativeEvent ? getWxAppEvent(raw, props, eventTypes[name] ?? name.slice(2).toLowerCase()) : raw
      if (fn({ ...event, instance: api }, page.owner) === false) {
        event?.stopPropagation?.()
        event?.preventDefault?.()
        return false
      }
    }
  }
  return React.createElement(element.type, attributes, children)
}

// Keep module evaluation outside React's event path and only wrap nodes marked
// by the compiler. Unrelated handlers, including page closures, remain unchanged.
function bind (children: React.ReactNode, page: ScriptPage, sheet: Props): React.ReactNode {
  if (Array.isArray(children)) return React.Children.toArray(children).map(child => bind(child, page, sheet))
  if (!React.isValidElement<Props>(children) || children.type === Script) return children
  const body = children.props.children
  const child = body == null || typeof body === 'function'
    ? children : React.cloneElement(children, undefined, bind(body, page, sheet))
  return typeof child.props.__wxsEvents === 'string'
    ? <ScriptNode key={child.key ?? undefined} element={child} page={page} sheet={sheet} />
    : child
}

export default function Script ({ factories, sheets, children }: Scripts) {
  const scope = React.useContext(QueryContext)
  const page = React.useMemo(() => scope?.scripts() ?? new ScriptPage(), [scope])
  React.useEffect(() => () => { if (!scope) page.dispose() }, [scope, page])
  if (!factories || typeof children !== 'function') {
    throw new Error('Script requires the HTYF compileMode transform')
  }
  const sheet = Object.assign(Object.create(null), ...sheets.map(styles => styles?.default ?? styles))
  return <>{bind(children(...factories.map(page.load)), page, sheet)}</>
}
