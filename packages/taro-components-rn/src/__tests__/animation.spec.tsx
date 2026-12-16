import { act, fireEvent, render } from '@testing-library/react-native'
import * as React from 'react'
import { StyleSheet } from 'react-native'

import { createAnimation } from '../../../taro-rn/src/lib/createAnimation'
import Button from '../components/Button'
import Image from '../components/Image'
import Text from '../components/Text'
import View from '../components/View'
import { prepareStep, type Step } from '../components/hooks/animation'

const advance = (ms: number) => act(() => { jest.advanceTimersByTime(ms) })
const roundTrip = (animation: Taro.Animation) => JSON.parse(JSON.stringify(animation.export()))

beforeEach(() => { jest.useFakeTimers() })
afterEach(() => { jest.useRealTimers() })

test('step groups concurrent properties, applies overrides once and clears the exported queue', () => {
  const a = createAnimation({ duration: 200, delay: 15 })
  const plan = a.opacity(0).scale(2).opacity(0.2).step({ duration: 0, delay: 0 }).rotate(90).step().export()
  expect(plan.actions).toHaveLength(2)
  expect(plan.actions[0].option).toMatchObject({ duration: 0, delay: 0, transformOrigin: '50% 50% 0' })
  expect(plan.actions[0].animates).toEqual([{ type: 'opacity', args: [0.2] }, { type: 'scale', args: [2] }])
  expect(plan.actions[1].option).toMatchObject({ duration: 200, delay: 15 })
  expect(a.export().actions).toEqual([])
  expect(a.scaleY(1).step().export().actions).toHaveLength(1)
  expect(plan.actions).toHaveLength(2)
})

test('interpolates geometry, color, opacity and transforms from the specified style', () => {
  const a = createAnimation({ transformOrigin: '0 0 0' })
  const step: Step = roundTrip(a.width('50%').left('40px').opacity(0).backgroundColor('#ffffff')
    .translate(6, 4).rotateX(180).scale(2).skew(10, 20).step()).actions[0]
  const interpolate = prepareStep(step, { width: '20%', left: 10, backgroundColor: '#000000' },
    { values: {}, transforms: new Map() })
  expect(interpolate(0.5).style).toMatchObject({
    opacity: 0.5, width: '35%', left: 25, backgroundColor: 'rgba(128,128,128,1)', transformOrigin: '0 0 0',
    transform: [{ translateX: 3 }, { translateY: 2 }, { rotateX: '90deg' }, { scaleX: 1.5 },
      { scaleY: 1.5 }, { skewX: '5deg' }, { skewY: '10deg' }]
  })
})

test('maps affine matrices and rotation about a 3D axis to RN column-major matrices', () => {
  const a = createAnimation()
  const step = roundTrip(a.matrix(1, 2, 3, 4, 5, 6).rotate3d(0, 0, 2, 90).translate3d(5, 6, 7).scaleZ(4).step()).actions[0]
  const { style } = prepareStep(step, {}, { values: {}, transforms: new Map() })(1)
  const transforms = (style as any).transform
  expect(transforms[0].matrix).toEqual([1, 2, 0, 0, 3, 4, 0, 0, 0, 0, 1, 0, 5, 6, 0, 1])
  expect(transforms[1].matrix[0]).toBeCloseTo(0)
  expect(transforms[1].matrix[1]).toBeCloseTo(1)
  expect(transforms[1].matrix[4]).toBeCloseTo(-1)
  expect(transforms[2].matrix.slice(12, 15)).toEqual([5, 6, 7])
  expect(transforms[3].matrix[10]).toBe(4)
})

test('delays each group, carries completed values and emits transitionend with the latest handler', () => {
  const a = createAnimation({ duration: 100, timingFunction: 'step-end' })
  const plan = roundTrip(a.opacity(0).step({ delay: 60 }).translateX(18).step({ timingFunction: 'step-start' }))
  const first = jest.fn()
  const second = jest.fn()
  const element = (callback: typeof first) =>
    <View id="target" testID="box" data-index={7} animation={plan} style={{ opacity: 1 }} onTransitionEnd={callback} />
  const root = render(element(first))
  const style = () => StyleSheet.flatten(root.getByTestId('box').props.style)
  advance(90)
  expect(style().opacity).toBe(1)
  root.rerender(element(second))
  advance(130)
  expect(first).not.toHaveBeenCalled()
  expect(second).toHaveBeenCalledTimes(1)
  expect(style()).toMatchObject({ opacity: 0, transform: [{ translateX: 18 }] })
  advance(200)
  expect(second).toHaveBeenCalledTimes(2)
  expect(second).toHaveBeenCalledWith(expect.objectContaining({
    type: 'transitionend', currentTarget: { id: 'target', dataset: { index: 7 } }
  }))
  expect(root.getByTestId('box').props.animation).toBeUndefined()
})

test('an interrupted export continues from its visible position and clears all pending work at unmount', () => {
  const end = jest.fn()
  const plan = (opacity: number, delay = 0) => roundTrip(createAnimation({ duration: 200, delay }).opacity(opacity).step())
  const element = (animation: object) => <View testID="box" onTransitionEnd={end} animation={animation} />
  const root = render(element(plan(0)))
  const opacity = () => StyleSheet.flatten(root.getByTestId('box').props.style).opacity
  advance(96)
  const middle = opacity()
  expect(middle).toBeGreaterThan(0.35)
  expect(middle).toBeLessThan(0.65)
  root.rerender(element(plan(1)))
  advance(32)
  expect(opacity()).toBeGreaterThan(middle)
  expect(opacity()).toBeLessThan(0.85)
  advance(250)
  expect(opacity()).toEqual(1)
  expect(end).toHaveBeenCalledTimes(1)
  root.rerender(element(plan(0, 200)))
  root.unmount()
  advance(500)
  expect(end).toHaveBeenCalledTimes(1)
})

test('text, bitmap images and buttons accept the same exported plan without stealing presses', () => {
  const press = jest.fn()
  const plan = roundTrip(createAnimation({ duration: 0 }).opacity(0.25).step())
  const root = render(<View>
    <Text animation={plan}>title</Text>
    <Image animation={plan} src="https://example.invalid/icon.jpg" />
    <Button animation={plan} onClick={press}>button</Button>
  </View>)
  advance(50)
  for (const node of [root.getByText('title'), root.getByTestId('image'), root.getByRole('button')]) {
    expect(node).toHaveStyle({ opacity: 0.25 })
  }
  fireEvent.press(root.getByRole('button'))
  expect(press).toHaveBeenCalledTimes(1)
})
