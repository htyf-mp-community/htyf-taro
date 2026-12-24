import { act, render } from '@testing-library/react-native'
import * as React from 'react'
import { View } from 'react-native'
import Swiper from '../components/Swiper'

const mockScroll = jest.fn()
jest.mock('react-native-pager-view', () => 'Pager')
jest.mock('react-native-reanimated-carousel', () => {
  const React = require('react')
  return { Carousel: React.forwardRef((props, ref) => {
    React.useImperativeHandle(ref, () => ({ scrollTo: mockScroll }))
    return React.createElement('TimedPager', { ...props, testID: 'timed' })
  }) }
})

it('uses duration independently of autoplay and controls the current slide', () => {
  const change = jest.fn(), finish = jest.fn()
  const page = (duration: number, current: number) => <Swiper duration={duration} current={current}
    autoplay interval={4500} vertical circular onChange={change} onAnimationFinish={finish}>
    <View /><View />
  </Swiper>
  const screen = render(page(500, 0))
  const pager = () => screen.getByTestId('timed').props
  expect(pager()).toMatchObject({ animation: { type: 'timing', duration: 500 }, autoplayInterval: 4500, orientation: 'vertical', loop: true })
  screen.rerender(page(1600, 1))
  expect(pager().animation.duration).toBe(1600)
  expect(mockScroll).toHaveBeenCalledWith({ index: 1, animated: true })
  act(() => pager().onSnapToItem(1))
  expect(change).toHaveBeenCalledWith({ detail: { current: 1 } })
  expect(finish).toHaveBeenCalledTimes(1)
  screen.rerender(page(0, 0))
  expect(mockScroll).toHaveBeenLastCalledWith({ index: 0, animated: false })
})
