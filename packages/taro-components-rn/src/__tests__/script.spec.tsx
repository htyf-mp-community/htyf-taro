import * as React from 'react'
import { act, render } from '@testing-library/react-native'
import { Dimensions, PanResponder, StyleSheet, Text } from 'react-native'
import { QueryContext, QueryScope } from '../query'
import Script from '../components/Script'
import { ScriptPage, type Factory } from '../components/Script/page'
import { scriptStyle } from '../components/Script/style'
import View from '../components/View'

afterEach(() => {
  jest.restoreAllMocks()
  jest.useRealTimers()
})

it('shares module state and dependencies within a page and isolates other pages', () => {
  const first = new QueryScope(), second = new QueryScope()
  const dep: Factory = module => { let count = 0; module.exports = () => ++count }
  const factory: Factory = (module, load, getDate, getRegExp, kind) => {
    module.exports = { next: load(dep), match: getRegExp('ab', 'i').test('AB'), type: kind(getDate(0)) }
  }
  expect(first.scripts().load(factory)).toMatchObject({ type: 'Date', match: true })
  expect(first.scripts().load(factory).next()).toBe(1)
  expect(first.scripts().load(dep)()).toBe(2)
  expect(second.scripts().load(factory).next()).toBe(1)
  const page = first.scripts()
  first.dispose()
  expect(() => page.load(factory)).toThrow('unloaded')
  expect(second.scripts().load(dep)()).toBe(2)
})

it('handles cycles through partial exports and allows retrying a failed module', () => {
  const page = new ScriptPage()
  const a: Factory = (module, load) => {
    module.exports.name = 'A'
    module.exports.b = load(b)
  }
  const b: Factory = (module, load) => { module.exports = { a: load(a) } }
  expect(page.load(a).b.a).toBe(page.load(a))
  let ok = false
  const retry: Factory = module => {
    if (!ok) throw new Error('bad initialization')
    module.exports = 42
  }
  expect(() => page.load(retry)).toThrow('bad initialization')
  ok = true
  expect(page.load(retry)).toBe(42)
})

it('maps class updates, rpx units, transforms and style resets to the real rendered node', () => {
  const scope = new QueryScope()
  const page = scope.scripts()
  const classes = { base: { color: '#485951' }, active: { color: '#cf5138' } }
  const factory: Factory = module => { module.exports = { label: 'ok' } }
  const tree = (extra: boolean) => <QueryContext.Provider value={scope}>
    <Script factories={[factory]} sheets={[{ default: classes }]}>
      {logic => <Text {...{ __wxsEvents: '', __wxsClass: ['base', { active: extra }] }}
        id='status' testID='status' data-user-id='A' style={{ marginTop: 1 }}>{logic.label}</Text>}
    </Script>
  </QueryContext.Provider>
  const root = render(tree(false))
  const current = () => StyleSheet.flatten(root.getByTestId('status').props.style)
  const code = page.owner.selectComponent('#status.base')
  expect(code.getDataset()).toEqual({ userId: 'A' })
  expect(page.owner.selectAllComponents('.base, .active')).toHaveLength(1)
  expect(current()).toMatchObject({ color: '#485951', marginTop: 1 })
  act(() => {
    code.addClass('active')
    code.setStyle('margin-top: 15rpx; font-weight: 600; transform: translate(2px, 5px) rotate(45deg)')
  })
  expect(code.hasClass('active')).toBe(true)
  expect(current()).toMatchObject({ color: '#cf5138', fontWeight: '600',
    transform: [{ translateX: 2 }, { translateY: 5 }, { rotate: '45deg' }] })
  expect(current().marginTop).toBeCloseTo(Dimensions.get('window').width / 50)
  act(() => { code.removeClass('active'); code.setStyle({ marginTop: '', color: 'blue' }) })
  expect(current()).toMatchObject({ marginTop: 1, color: 'blue' })
  act(() => { code.setStyle({ color: null }); code.setClass('active') })
  expect(current().color).toBe('#cf5138')
  root.rerender(tree(true))
  expect(page.owner.selectComponent('.active')).toBe(code)
  expect(page.owner.selectComponent('.base')).toBeNull()
  root.unmount()
  expect(page.owner.selectAllComponents('*')).toEqual([])
  expect(code.getDataset()).toEqual({})
})

it('uses Taro touch events, instance state and the page method receiver without double-invoking a callback', () => {
  const pan = jest.spyOn(PanResponder, 'create')
  const scope = new QueryScope()
  const receiver = { store: jest.fn() }
  scope.bindPageMethods(() => [receiver])
  const observations: any[] = []
  const tap = (event, owner) => {
    const state = event.instance.getState()
    state.count = (state.count || 0) + 1
    observations.push([event.type, event.instance.getDataset(), event.currentTarget.id])
    owner.callMethod('store', state.count)
    return false
  }
  const factory: Factory = module => { module.exports = { tap } }
  const tree = (value: string) => <QueryContext.Provider value={scope}>
    <Script factories={[factory]} sheets={[]}>
      {logic => <View {...{ __wxsEvents: 'onClick' }} id='go' data-row={value} onClick={logic.tap} />}
    </Script>
  </QueryContext.Provider>
  const root = render(tree('first'))
  const handlers = pan.mock.calls.map(([h]) => h).find(h => h.onStartShouldSetPanResponder?.({} as any, {} as any))!
  const stopPropagation = jest.fn(), preventDefault = jest.fn()
  const touch = timestamp => ({ nativeEvent: { timestamp, pageX: 10, pageY: 40 }, stopPropagation, preventDefault } as any)
  const click = () => act(() => {
    handlers.onPanResponderGrant!(touch(20), {} as any)
    handlers.onPanResponderRelease!(touch(60), { dx: 0, dy: 0 } as any)
  })
  click()
  root.rerender(tree('second'))
  click()
  expect(observations).toEqual([['tap', { row: 'first' }, 'go'], ['tap', { row: 'second' }, 'go']])
  expect(receiver.store.mock.calls).toEqual([[1], [2]])
  expect(receiver.store.mock.instances[0]).toBe(receiver)
  expect(stopPropagation).toHaveBeenCalledTimes(2)
  expect(preventDefault).toHaveBeenCalledTimes(2)
})

it('normalizes native touch movement, leaves page handlers alone and stops frames on unmount', () => {
  jest.useFakeTimers()
  const scope = new QueryScope()
  const updated = jest.fn(), queued = jest.fn(), ownerQueued = jest.fn(), detail = jest.fn()
  const move = (evt, owner) => {
    updated(evt.type, evt.touches[0].clientX)
    evt.instance.triggerEvent('change', { x: 1 })
    evt.instance.requestAnimationFrame(queued)
    owner.requestAnimationFrame(ownerQueued)
  }
  const root = render(<QueryContext.Provider value={scope}>
    <Script factories={[]} sheets={[]}>
      {() => <Text {...{ __wxsEvents: 'onTouchMove', onChange: detail }} id='test' testID='test' onTouchMove={move} />}
    </Script>
  </QueryContext.Provider>)
  const target = root.getByTestId('test')
  act(() => target.props.onTouchMove({ nativeEvent: { touches: [{ locationX: 7 }] } }))
  expect(updated).toHaveBeenCalledWith('touchmove', 7)
  expect(detail).toHaveBeenCalledWith(expect.objectContaining({ detail: { x: 1 } }))
  root.unmount()
  act(() => jest.advanceTimersByTime(40))
  expect(queued).not.toHaveBeenCalled()
  expect(ownerQueued).toHaveBeenCalledTimes(1)
  scope.scripts().owner.requestAnimationFrame(ownerQueued)
  scope.dispose()
  act(() => jest.advanceTimersByTime(50))
  expect(ownerQueued).toHaveBeenCalledTimes(1)
})

it('keeps state attached to the correct keyed node and assigns distinct keys to static siblings', () => {
  const errors = jest.spyOn(console, 'error')
  const scope = new QueryScope()
  const props = { __wxsEvents: '' }
  const tree = (items: string[]) => <QueryContext.Provider value={scope}>
    <Script factories={[]} sheets={[]}>{() => <View {...props}>
      <Text {...props}>before</Text>
      {items.map(id => <Text {...props} id={id} key={id}>{id}</Text>)}
      <Text {...props}>after</Text>
    </View>}</Script>
  </QueryContext.Provider>
  const root = render(tree(['a', 'b']))
  const owner = scope.scripts().owner
  const node = owner.selectComponent('#a')
  node.getState().index = 1
  root.rerender(tree(['b', 'a']))
  expect(owner.selectComponent('#a')).toBe(node)
  expect(owner.selectComponent('#b').getState()).toEqual({})
  root.rerender(tree([]))
  expect(owner.selectComponent('#a')).toBeNull()
  expect(errors.mock.calls.filter(([message]) => /same key|unique.*key/.test(String(message)))).toHaveLength(0)
})

it('converts style values without treating percentages and colors as pixels', () => {
  expect(scriptStyle({ 'margin-left': '-12rpx', width: '30%', color: 'rgb(1, 2, 3)', opacity: '0.2' }, 375))
    .toEqual({ marginLeft: -6, width: '30%', color: 'rgb(1, 2, 3)', opacity: 0.2 })
  expect(scriptStyle('transform: scale(1.25,2) translateX(-5rpx)', 750))
    .toEqual({ transform: [{ scaleX: 1.25 }, { scaleY: 2 }, { translateX: -5 }] })
})
