import * as React from 'react'
import { Text } from 'react-native'
import { render } from '@testing-library/react-native'
import { gridPositions } from '../components/GridView'
import ListView from '../components/ListView'
import MatchMedia from '../components/MatchMedia'
import RootPortal from '../components/RootPortal'
import NavigationBar from '../components/NavigationBar'
import { matchesMedia } from '../query'
import * as navigation from '@htyf-mp/taro-router-rn'

jest.mock('@htyf-mp/taro-router-rn', () => ({
  setNavigationBarTitle: jest.fn(async () => ({})),
  setNavigationBarColor: jest.fn(async () => ({})),
  showNavigationBarLoading: jest.fn(async () => ({})),
  hideNavigationBarLoading: jest.fn(async () => ({}))
}))

it('uses the same viewport constraints for MatchMedia and observers', () => {
  expect(matchesMedia({ minWidth: 390, maxWidth: 390, orientation: 'portrait' }, 390, 844)).toBe(true)
  expect(matchesMedia({ orientation: 'landscape' }, 390, 844)).toBe(false)
  const screen = render(<MatchMedia minWidth={0}><Text>wide</Text></MatchMedia>)
  expect(screen.getByText('wide')).toBeTruthy()
  screen.rerender(<MatchMedia minWidth={99999}><Text>wide</Text></MatchMedia>)
  expect(screen.queryByText('wide')).toBeNull()
})

it('places each masonry cell in the shortest column and does not add a trailing gap', () => {
  expect(gridPositions([110, 40, 20, 30], 2, 5)).toEqual({
    cells: [{ top: 0, column: 0 }, { top: 0, column: 1 }, { top: 45, column: 1 }, { top: 70, column: 1 }],
    height: 110
  })
})

it('renders inline when the portal is disabled and applies list insets in CSS order', () => {
  const screen = render(<RootPortal enable={false}>
    <ListView padding={[1, 2, 3, 4]} testID='list'><Text>inline</Text></ListView>
  </RootPortal>)
  expect(screen.getByText('inline')).toBeTruthy()
  expect(screen.getByTestId('list')).toHaveStyle({ paddingTop: 1, paddingRight: 2, paddingBottom: 3, paddingLeft: 4 })
})

it('updates the native navigation bar and removes its loading indicator on unmount', () => {
  const screen = render(<NavigationBar title='Home' backgroundColor='#eee' loading />)
  expect(navigation.setNavigationBarTitle).toHaveBeenCalledWith({ title: 'Home' })
  expect(navigation.setNavigationBarColor).toHaveBeenCalledWith({ frontColor: '#000000', backgroundColor: '#eee' })
  expect(navigation.showNavigationBarLoading).toHaveBeenCalledTimes(1)
  screen.unmount()
  expect(navigation.hideNavigationBarLoading).toHaveBeenCalledTimes(1)
})
