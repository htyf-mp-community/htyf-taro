import { fireEvent, render } from '@testing-library/react-native'
import * as React from 'react'

import Text from '../components/Text'

describe('<Text />', () => {
  it('decodes supported entities once and preserves nested children', () => {
    const screen = render(<Text decode space='ensp'>{'A  B&lt;&gt;&amp;lt;&nbsp;'}<Text>末尾</Text></Text>)
    expect(screen.toJSON().children).toContain('A\u2002\u2002B<>&lt;\u00a0')
    expect(screen.getByText('末尾')).toBeTruthy()
    screen.rerender(<Text space='nbsp'>{' &gt;'}</Text>)
    expect(screen.toJSON().children).toEqual(['\u00a0&gt;'])
    screen.rerender(<Text space='emsp'>{'  '}</Text>)
    expect(screen.toJSON().children).toEqual(['\u2003\u2003'])
  })

  it('simple structure check', () => {
    const { getByText } = render(<Text>Miao miao miao~</Text>)
    expect(getByText('Miao miao miao~')).toHaveTextContent('Miao miao miao~')
  })

  it('onClick', () => {
    const onClick = jest.fn()
    const { getByText } = render(<Text onClick={onClick}>Test Text</Text>)
    fireEvent.press(getByText('Test Text'))
    expect(onClick).toHaveBeenCalled()
  })
})
