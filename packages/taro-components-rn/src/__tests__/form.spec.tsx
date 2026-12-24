import { fireEvent, render } from '@testing-library/react-native'
import * as React from 'react'
import { View } from 'react-native'
import Button from '../components/Button'
import Checkbox from '../components/Checkbox'
import CheckboxGroup from '../components/CheckboxGroup'
import Form from '../components/Form'
import Input from '../components/Input'
import Textarea from '../components/Textarea'

it('submits only mounted checkboxes after removing, reordering and clearing options', () => {
  const submit = jest.fn()
  const page = (items: string[]) => <Form onSubmit={submit}>
    <CheckboxGroup name='items'>
      {items.map(value => <View key={value}><Checkbox value={value} checked /></View>)}
    </CheckboxGroup>
    <Button formType='submit'>submit</Button>
  </Form>
  const screen = render(page(['A', 'B', 'C']))
  for (const items of [['A', 'B', 'C'], ['C', 'A'], []]) {
    screen.rerender(page(items))
    fireEvent.press(screen.getByText('submit'))
  }
  expect(submit.mock.calls.map(([event]) => event.detail.value.items)).toEqual([['A', 'B', 'C'], ['C', 'A'], []])
})

it('submits live values, preserves event data and resets without mutating earlier results', () => {
  const submit = jest.fn()
  const reset = jest.fn()
  const click = jest.fn()
  const change = jest.fn()
  const { getByText, getByPlaceholderText } = render(
    <Form onSubmit={submit} onReset={reset}>
      <View>
        <Input name='title' placeholder='title' onInput={change} />
        <Textarea name='body' placeholder='body' defaultValue='initial' />
      </View>
      <Button formType='submit' id='send' data-item-id={42} onClick={click}>submit</Button>
      <Button formType='reset'>reset</Button>
    </Form>
  )
  fireEvent.changeText(getByPlaceholderText('title'), 'live')
  fireEvent.changeText(getByPlaceholderText('body'), 'updated')
  fireEvent.press(getByText('submit'), { nativeEvent: { pageX: 7, pageY: 9 } })
  expect(change).toHaveBeenCalledTimes(1)
  expect(click.mock.calls[0][0]).toMatchObject({
    type: 'tap', detail: { x: 7, y: 9 }, currentTarget: { id: 'send', dataset: { itemId: 42 } }
  })
  fireEvent(getByPlaceholderText('title'), 'blur')
  fireEvent.press(getByText('reset'))
  fireEvent.press(getByText('submit'))
  expect(reset).toHaveBeenCalledTimes(1)
  expect(submit.mock.calls[0][0].detail.value).toEqual({ title: 'live', body: 'updated' })
  expect(submit.mock.calls[1][0].detail.value).toEqual({ title: '', body: 'initial' })
})

it('keeps controlled values and omits unmounted fields', () => {
  const submit = jest.fn()
  const form = (show: boolean) => <Form onSubmit={submit}>
    {show && <Input name='optional' value='removed' />}
    <Input name='title' value='controlled' />
    <Button formType='reset'>reset</Button>
    <Button formType='submit'>submit</Button>
  </Form>
  const screen = render(form(true))
  screen.rerender(form(false))
  fireEvent.press(screen.getByText('reset'))
  fireEvent.press(screen.getByText('submit'))
  expect(submit.mock.calls[0][0].detail.value).toEqual({ title: 'controlled' })
})
