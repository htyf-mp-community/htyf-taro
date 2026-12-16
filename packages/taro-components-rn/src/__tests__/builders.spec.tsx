import * as React from 'react'
import { Text } from 'react-native'
import { act, fireEvent, render } from '@testing-library/react-native'
import GridBuilder from '../components/GridBuilder'
import ListBuilder from '../components/ListBuilder'
import StickyHeader from '../components/StickyHeader'
import StickySection from '../components/StickySection'
import { createScrollPosition, ScrollPosition } from '../components/scrollPosition'

it('builds visible fixed-height items and disposes rows as they leave the scroll window', () => {
  const position = createScrollPosition()
  position.update(0, 40)
  const built = jest.fn(), disposed = jest.fn()
  const screen = render(<ScrollPosition.Provider value={position}>
    <ListBuilder type='static' childHeight={20} list={[]} childCount={100} onItemBuild={built} onItemDispose={disposed}>
      {(_, index) => <Text>{'row' + index}</Text>}
    </ListBuilder>
  </ScrollPosition.Provider>)
  expect(screen.getByText('row0')).toBeTruthy()
  expect(screen.queryByText('row10')).toBeNull()
  expect(built).toHaveBeenCalledTimes(3)
  act(() => position.update(200, 40))
  expect(screen.getByText('row10')).toBeTruthy()
  expect(disposed).toHaveBeenCalledWith({ detail: { index: 0 } })
  screen.unmount()
  expect(disposed).toHaveBeenCalledTimes(built.mock.calls.length)
})

it('supports explicit grid children, item creation and cleanup', () => {
  const disposed = jest.fn()
  const screen = render(<GridBuilder list={[1, 2]} crossAxisCount={2} onItemDispose={disposed}>
    <Text>A</Text><Text>B</Text>
  </GridBuilder>)
  expect(screen.getByText('B')).toBeTruthy()
  screen.unmount()
  expect(disposed).toHaveBeenCalledTimes(2)
})

it('pins with the requested offset, then releases at the section bottom', () => {
  const position = createScrollPosition()
  const change = jest.fn()
  const screen = render(<ScrollPosition.Provider value={position}>
    <StickySection testID='section'>
      <StickyHeader testID='header' offsetTop={5} onStickOnTopChange={change}><Text>Header</Text></StickyHeader>
    </StickySection>
  </ScrollPosition.Provider>)
  fireEvent(screen.getByTestId('section'), 'layout', { nativeEvent: { layout: { y: 40, height: 100 } } })
  fireEvent(screen.getByTestId('header'), 'layout', { nativeEvent: { layout: { y: 5, height: 20 } } })
  act(() => position.update(60, 200))
  expect(screen.getByTestId('header')).toHaveStyle({ transform: [{ translateY: 20 }] })
  act(() => position.update(132, 200))
  expect(screen.getByTestId('header')).toHaveStyle({ transform: [{ translateY: 75 }] })
  expect(change.mock.calls.map(args => args[0].detail.isStickOnTop)).toEqual([true, false])
})
