import React from 'react'
import { fireEvent, render, waitFor } from '@testing-library/react-native'
import { RootSiblingParent } from 'react-native-root-siblings'
import { getMapLocator } from '@htyf-mp/taro-runtime-rn'
import { chooseLocation, dismissLocation, openLocation } from '../src/lib/mapScreen'
import { createMapContext } from '../src/lib/createMapContext'

jest.mock('@htyf-mp/taro-runtime-rn', () => {
  const RN = require('react-native')
  const React = require('react')
  return {
    getMapLocator: jest.fn(),
    LocationMap: ({ onClick }) => React.createElement(RN.Pressable, {
      testID: 'map', onPress: () => onClick?.({ latitude: 31, longitude: 121 })
    })
  }
})
jest.mock('expo-location', () => ({
  reverseGeocodeAsync: jest.fn(async () => [{ name: '公园', formattedAddress: '湖边' }])
}))

afterEach(dismissLocation)

it('resolves the selected coordinates, cancels on dismissal, and rejects invalid positions', async () => {
  const screen = render(<RootSiblingParent />)
  const start = { latitude: 33, longitude: 118 }
  const task = chooseLocation(start)
  fireEvent.press(await waitFor(() => screen.getByTestId('map')))
  fireEvent.press(screen.getByText('确定'))
  await expect(task).resolves.toEqual({
    latitude: 31, longitude: 121, address: '湖边', name: '公园', errMsg: 'chooseLocation:ok'
  })
  const complete = jest.fn()
  const pending = chooseLocation({ ...start, complete })
  dismissLocation()
  await expect(pending).rejects.toEqual({ errMsg: 'chooseLocation:fail cancel' })
  expect(complete).toHaveBeenCalledTimes(1)
  await expect(openLocation({ latitude: 99, longitude: 10 })).rejects.toMatchObject({ errMsg: 'openLocation:fail invalid coordinates' })
  await openLocation({ ...start, name: '目的地' })
  fireEvent.press(await waitFor(() => screen.getByText('关闭')))
  await waitFor(() => expect(screen.queryByText('目的地')).toBeNull())
})

it('scopes map methods to the page that created the context', async () => {
  const a = { latitude: 12, longitude: 34 }, b = { latitude: 22, longitude: 44 }
  const map = {
    getCamera: async () => ({ center: a, heading: 32, pitch: 9, zoom: 13 }),
    getMapBoundaries: async () => ({ northEast: b, southWest: a }),
    fitToCoordinates: jest.fn(), animateCamera: jest.fn()
  }
  const locate = jest.fn(() => map)
  ;(getMapLocator as jest.Mock).mockReturnValue(locate)
  const context = createMapContext('area')
  await expect(context.getCenterLocation()).resolves.toMatchObject(a)
  await expect(context.getScale()).resolves.toMatchObject({ scale: 13 })
  await expect(context.getRegion()).resolves.toMatchObject({ northeast: b, southwest: a })
  await context.moveToLocation(b)
  expect(map.animateCamera).toHaveBeenCalledWith({ center: b })
  await context.includePoints({ points: [a, b], padding: [2, 4] })
  expect(map.fitToCoordinates).toHaveBeenCalledWith([a, b], {
    animated: true, edgePadding: { top: 2, bottom: 2, left: 4, right: 4 }
  })
  locate.mockImplementation(() => { throw new Error('map component not found') })
  await expect(context.getCenterLocation()).rejects.toEqual({ errMsg: 'getCenterLocation:fail map component not found' })
})
