import * as React from 'react'
import { act, fireEvent, render } from '@testing-library/react-native'
import { Text, View } from 'react-native'
import { QueryContext, QueryScope } from '../query'
import { NativeComponent, NativeSlot, Slot } from '../components/Slot'

function scopeFor (implementation: React.ComponentType<any>) {
  const scope = new QueryScope()
  scope.nativeComponents = new Map([['service-card', () => ({ default: implementation })]])
  return scope
}

function Card ({ title }: { title?: string }) {
  return <View>
    {!!title && <Text>{title}</Text>}
    <NativeSlot name='heading' />
    <NativeSlot />
    <NativeSlot name='action' />
  </View>
}

it('projects named, fragment, repeated and unwrapped children in outlet order, omitting unmatched items', () => {
  const scope = scopeFor(Card)
  const press = jest.fn()
  const { getByText, getAllByText, getByTestId, unmount } = render(<QueryContext.Provider value={scope}>
    <NativeComponent __htyfTag='service-card' props={{ title: 'label' }}>
      <Slot name='action'><Text onPress={press}>action</Text></Slot>
      <Text>body</Text>
      <>
        <Slot name='heading' testID='styled' style={{ padding: 8 }}><Text>first</Text></Slot>
        {false && <Slot name='heading'>gone</Slot>}
        <Slot name='heading'><Text>second</Text></Slot>
      </>
      <Slot name='missing'>unused</Slot>
      plain
    </NativeComponent>
  </QueryContext.Provider>)
  expect(getAllByText(/./).map(t => t.props.children)).toEqual(['label', 'first', 'second', 'body', 'plain', 'action'])
  expect(getByTestId('styled')).toHaveStyle({ padding: 8 })
  expect(getByTestId('styled').props.name).toBeUndefined()
  fireEvent.press(getByText('action'))
  expect(press).toHaveBeenCalledTimes(1)
  unmount()
  scope.dispose()
  expect(scope.nativeComponents).toBeUndefined()
})

it('preserves keyed interactive children when slots reorder and removes stale content', () => {
  const scope = scopeFor(Card)
  function Counter ({ name }) {
    const [count, update] = React.useState(0)
    return <Text onPress={() => update(count + 1)}>{name + count}</Text>
  }
  const tree = (entries: string[]) => <QueryContext.Provider value={scope}>
    <NativeComponent __htyfTag='service-card'>
      {entries.map(key => <Slot name='action' key={key}><Counter name={key} /></Slot>)}
    </NativeComponent>
  </QueryContext.Provider>
  const ui = render(tree(['a', 'b']))
  fireEvent.press(ui.getByText('a0'))
  ui.rerender(tree(['b', 'a']))
  expect(ui.getAllByText(/./).map(t => t.props.children)).toEqual(['b0', 'a1'])
  ui.rerender(tree([]))
  expect(ui.queryByText('a1')).toBeNull()
})

it('keeps callers distinct when nested outlets forward default and named content through another component', () => {
  const scope = scopeFor(Card)
  function Forward () {
    return <NativeComponent __htyfTag='service-card'>
      <NativeSlot />
      <Slot name='action'><NativeSlot name='heading' /></Slot>
    </NativeComponent>
  }
  scope.nativeComponents!.set('forward-card', () => Forward)
  const tree = render(<QueryContext.Provider value={scope}>
    {['A', 'B'].map(id => <NativeComponent key={id} __htyfTag='forward-card'>
      <Slot name='heading'><Text>{'heading' + id}</Text></Slot>
      <Text>{'body' + id}</Text>
    </NativeComponent>)}
    <NativeSlot name='heading' />
  </QueryContext.Provider>)
  expect(tree.getAllByText(/./).map(t => t.props.children)).toEqual(['bodyA', 'headingA', 'bodyB', 'headingB'])
})

it('uses the rendering page to resolve a tag, including fallback for a missing registration', () => {
  const second = scopeFor(() => <Text>alternate</Text>)
  const tree = render(<>
    <QueryContext.Provider value={scopeFor(Card)}>
      <NativeComponent __htyfTag='service-card'>original</NativeComponent>
    </QueryContext.Provider>
    <QueryContext.Provider value={second}>
      <NativeComponent __htyfTag='service-card'>ignored</NativeComponent>
      <NativeComponent __htyfTag='other-widget' props={{ title: 'native' }}><Text>pass through</Text></NativeComponent>
    </QueryContext.Provider>
  </>)
  expect(tree.getAllByText(/./).map(t => t.props.children)).toEqual(['original', 'alternate', 'pass through'])
})

it('renders a placeholder until the async component can receive its current props and slots, then releases it', async () => {
  const scope = scopeFor(Card)
  let finish!: (module: unknown) => void
  const module = new Promise(resolve => { finish = resolve })
  const source = { current: undefined as unknown, start: () => module.then(value => { source.current = value }) }
  scope.asyncComponents = new Map([['latest', { source, placeholder: 'pending' }]])
  scope.nativeComponents!.set('pending', () => () => <Text>waiting</Text>)
  const tree = (title: string) => <QueryContext.Provider value={scope}>
    <NativeComponent __htyfTag='latest' props={{ title }}><Text>child</Text></NativeComponent>
  </QueryContext.Provider>
  const { getByText, queryByText, unmount, rerender } = render(tree('previous'))
  expect(getByText('waiting')).toBeTruthy()
  expect(queryByText('child')).toBeNull()
  rerender(tree('current'))
  await act(async () => { finish({ default: Card }); await module })
  expect(queryByText('waiting')).toBeNull()
  expect(queryByText('previous')).toBeNull()
  expect(getByText('current')).toBeTruthy()
  expect(getByText('child')).toBeTruthy()
  unmount()
  scope.dispose()
  expect(scope.asyncComponents).toBeUndefined()
})
