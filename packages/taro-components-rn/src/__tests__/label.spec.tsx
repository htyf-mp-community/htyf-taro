import { fireEvent, render } from '@testing-library/react-native'
import * as React from 'react'
import { Text } from 'react-native'
import Label from '../components/Label'
import Checkbox from '../components/Checkbox'
import Switch from '../components/Switch'
import RadioGroup from '../components/RadioGroup'
import Radio from '../components/Radio'
import Button from '../components/Button'
import { QueryContext, QueryScope } from '../query'

it('resolves labels in their own page and releases targets on rename and unmount', () => {
  const scopes = [new QueryScope(), new QueryScope()]
  const taps = [jest.fn(), jest.fn()]
  const page = (id?: string) => <>{scopes.map((scope, i) => <QueryContext.Provider key={i} value={scope}>
    <Label for='city'><Text>city {i}</Text></Label>
    <RadioGroup onChange={taps[i]}>{(i || id) ? <Radio id={i ? 'city' : id} value='gz' /> : null}</RadioGroup>
  </QueryContext.Provider>)}</>
  const screen = render(page('city'))
  const press = () => fireEvent(screen.getByText('city 0'), 'click')
  press()
  expect(taps[0]).toHaveBeenCalledWith({ detail: { value: 'gz' } })
  expect(taps[1]).not.toHaveBeenCalled()
  screen.rerender(page('changed'))
  press()
  screen.rerender(page())
  press()
  expect(taps[0]).toHaveBeenCalledTimes(1)
})

it('activates external controls once and respects disabled and nested controls', () => {
  const box = jest.fn(), toggle = jest.fn(), button = jest.fn(), nested = jest.fn()
  const screen = render(<QueryContext.Provider value={new QueryScope()}>
    <Label for='box'><Text>box</Text></Label><Checkbox id='box' value='1' onChange={box} />
    <Label for='switch'><Text>switch</Text></Label><Switch id='switch' onChange={toggle} />
    <Label for='button'><Text>button</Text></Label><Button id='button' onClick={button}>target</Button>
    <Label for='disabled'><Text>disabled</Text></Label><Switch id='disabled' disabled onChange={toggle} />
    <Label><Text>nested</Text><Checkbox value='2' onChange={nested} /></Label>
  </QueryContext.Provider>)
  for (const name of ['box', 'switch', 'button', 'disabled', 'nested']) fireEvent(screen.getByText(name), 'click')
  for (const fn of [box, toggle, button, nested]) expect(fn).toHaveBeenCalledTimes(1)
  fireEvent(screen.getByText('box'), 'click')
  expect(box.mock.calls.map(([event]) => event.checked)).toEqual([true, false])
})
