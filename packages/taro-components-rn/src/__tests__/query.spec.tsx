import { QueryScope, datasetOf } from '../query'

afterEach(() => { jest.useRealTimers() })

function target (id: string, x: number, y: number, delay = 0) {
  return {
    props: { id, className: 'card selected', 'data-post-id': 7 },
    node: { measureInWindow: callback => setTimeout(() => callback(x, y, 50, 60), delay) },
    scroll: () => ({ scrollLeft: 4, scrollTop: 8 })
  }
}

it('isolates pages and returns queued results in selector order', async () => {
  const a = new QueryScope()
  const b = new QueryScope()
  const release = a.register(target('one', 1, 10, 5))
  a.register(target('two', 2, 20))
  b.register(target('one', 100, 0))
  const callbacks = []
  const query = a.query()
  query.select('#one').boundingClientRect(rect => callbacks.push(rect.id))
  query.select('.card#two').scrollOffset(data => callbacks.push(data.id))
  query.selectAll('.card.selected').fields({ id: true, size: true })
  query.select('#missing').boundingClientRect()
  a.scroll = { scrollLeft: 0, scrollTop: 90 }
  query.selectViewport().scrollOffset()
  const [first, second, all, missing, viewport] = await query.exec(() => callbacks.push('done'))
  expect(first).toMatchObject({ left: 1, top: 10, right: 51, bottom: 70, dataset: { postId: 7 } })
  expect(second).toMatchObject({ scrollLeft: 4, scrollTop: 8 })
  expect(all).toEqual([{ id: 'one', width: 50, height: 60 }, { id: 'two', width: 50, height: 60 }])
  expect(missing).toBeNull()
  expect(viewport).toMatchObject({ scrollTop: 90 })
  expect(callbacks).toEqual(['one', 'two', 'done'])
  release()
  expect(await query.select('#one').boundingClientRect().exec()).toEqual([null])
  expect(b.find('#one')).toHaveLength(1)
})

it('ignores unmounted nodes and normalizes data-* names without copying other props', async () => {
  expect(datasetOf({ 'data-order-item': 42, onPress: () => {} })).toEqual({ orderItem: 42 })
  const scope = new QueryScope()
  const release = scope.register(target('old', 0, 0, 1))
  const task = scope.query().select('#old').boundingClientRect().exec()
  release()
  await expect(task).resolves.toEqual([null])
})

it('delivers intersection threshold crossings and disconnects on page disposal', async () => {
  jest.useFakeTimers()
  const scope = new QueryScope()
  const item = target('card', 0, 0)
  scope.register(target('parent', 0, 0))
  scope.register(item)
  const seen = jest.fn()
  const observer = scope.intersectionObserver(undefined, { thresholds: [0, 0.5] })
  observer.relativeTo('#parent').observe('#card', seen)
  // Flush the observer and both asynchronous measurements independently of machine load.
  const tick = () => jest.advanceTimersByTimeAsync(30)
  await tick()
  expect(seen).toHaveBeenCalledWith(expect.objectContaining({ id: 'card', intersectionRatio: 1 }))
  item.node = target('card', 0, 90).node
  scope.changed()
  await tick()
  expect(seen).toHaveBeenLastCalledWith(expect.objectContaining({ intersectionRatio: 0 }))
  scope.dispose()
  scope.register(target('card', 0, 0))
  await tick()
  expect(seen).toHaveBeenCalledTimes(2)
})

it('reports the viewport media query state on observe', () => {
  const scope = new QueryScope()
  const seen = jest.fn()
  scope.mediaObserver().observe({ minWidth: 0 }, seen)
  expect(seen).toHaveBeenCalledWith({ matches: true })
  scope.dispose()
})
