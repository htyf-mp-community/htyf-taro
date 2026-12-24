import NativeSlider from '@react-native-community/slider'
import { render } from '@testing-library/react-native'
import * as React from 'react'
import Slider from '../components/Slider'

jest.mock('@react-native-community/slider', () => 'NativeSlider')

it('forwards the block size to the native thumb within the 12–28 range', () => {
  const screen = render(<Slider />)
  const size = () => screen.UNSAFE_getByType(NativeSlider).props.thumbSize
  expect(size()).toBe(28)
  for (const [blockSize, expected] of [[4, 12], [20, 20], [80, 28]]) {
    screen.rerender(<Slider blockSize={blockSize} />)
    expect(size()).toBe(expected)
  }
})
