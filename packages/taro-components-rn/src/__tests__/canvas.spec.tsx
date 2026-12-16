import * as React from 'react'
import { fireEvent, render } from '@testing-library/react-native'
import Canvas from '../components/Canvas'
import { QueryContext, QueryScope } from '../query'

// Pixel tests use Skia's CanvasKit build. These tests only exercise the RN wrapper.
jest.mock('@shopify/react-native-skia', () => ({ Canvas: 'Canvas', Image: 'Image' }))
const host = { createNodeMock: () => ({}) }
const layout = (width: number, height: number) => ({ nativeEvent: { layout: { x: 0, y: 0, width, height } } })

it('keeps display size separate from buffer dimensions and resolves canvasId inside the page', async () => {
  const scope = new QueryScope()
  const ready = jest.fn()
  const root = render(
    <QueryContext.Provider value={scope}>
      <Canvas id="node" type="2d" testID="modern" onReady={ready} />
      <Canvas id="other" canvasId="legacy" testID="legacy" />
    </QueryContext.Provider>,
    host
  )
  fireEvent(root.getByTestId('modern'), 'layout', layout(200, 100))
  fireEvent(root.getByTestId('legacy'), 'layout', layout(240, 120))
  const [result] = await scope.query().select('#node').node().exec()
  expect(result.node).toBe(scope.canvas('node'))
  expect(result.node.width).toBe(300)
  result.node.width = 400
  fireEvent(root.getByTestId('modern'), 'layout', layout(300, 100))
  expect(result.node.width).toBe(400)
  expect(ready).toHaveBeenCalledTimes(1)
  expect(scope.canvas('legacy').width).toBe(240)
  expect(() => scope.canvas('other')).toThrow(/not found/)
  expect(() => new QueryScope().canvas('legacy')).toThrow(/not found/)
  root.unmount()
  expect(result.node.closed).toBe(true)
  expect(() => scope.canvas('node')).toThrow(/not found/)
})

it('passes touch coordinates relative to the canvas and preserves all pointers', () => {
  const onTouchMove = jest.fn()
  const root = render(<Canvas disableScroll id="plot" data-row="3" onTouchMove={onTouchMove} />)
  const point = (identifier: number) => ({ identifier, pageX: 41, pageY: 52, locationX: 11, locationY: 12 })
  const input = root.UNSAFE_getByProps({ cancelable: false })
  expect(input.props.cancelable).toBe(false)
  input.props.onTouchMove({ nativeEvent: { touches: [point(1), point(2)], changedTouches: [point(1)] } })
  expect(onTouchMove.mock.calls[0][0]).toMatchObject({
    type: 'touchmove',
    currentTarget: { id: 'plot', dataset: { row: '3' } },
    touches: [
      { identifier: 1, x: 11, y: 12 },
      { identifier: 2, x: 11, y: 12 }
    ],
    changedTouches: [{ identifier: 1, x: 11, y: 12 }]
  })
})

it('reports an unsupported rendering mode instead of silently providing a 2D canvas', () => {
  const error = jest.fn()
  const scope = new QueryScope()
  render(
    <QueryContext.Provider value={scope}>
      <Canvas id="plot" type="webgl" onError={error} />
    </QueryContext.Provider>,
    host
  )
  expect(error).toHaveBeenCalledWith(
    expect.objectContaining({ detail: { errMsg: 'canvas:fail unsupported canvas type webgl' } })
  )
  expect(() => scope.canvas('plot')).toThrow(/not found/)
})
