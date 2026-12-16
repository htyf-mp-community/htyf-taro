import { closeMedia, mediaItems, previewMedia } from '../src/lib/mediaPreview'
import RootSiblings from 'react-native-root-siblings'

jest.mock('react-native-root-siblings', () => jest.fn().mockImplementation(() => ({destroy: jest.fn()})))
jest.mock('@htyf-mp/taro-runtime-rn', () => ({ PreviewVideo: 'Video' }))
const sources = [{url: 'https://example.org/a.png'},
  {url: 'https://example.org/b.mp4', type: 'video' as const, poster: 'https://example.org/c.jpg'}]

afterEach(() => { closeMedia(); jest.clearAllMocks() })
it('defaults to an image, keeps the selected video poster and hides the optional menu', () => {
  const {items, current, showmenu} = mediaItems({sources, current: 1, showmenu: false})
  expect(items[0].type).toBe('image')
  expect(items[1].poster).toBe(sources[1].poster)
  expect(current).toBe(1)
  expect(showmenu).toBe(false)
})

it('validates before switching previews and an old close callback cannot dismiss a newer preview', async () => {
  const ctor = RootSiblings as unknown as jest.Mock
  const complete = jest.fn()
  await expect(previewMedia({sources, complete})).resolves.toEqual({errMsg: 'previewMedia:ok'})
  const old = ctor.mock.results[0].value
  const close = ctor.mock.calls[0][0].props.close
  await expect(previewMedia({sources, current: -1})).rejects.toMatchObject({errMsg: 'previewMedia:fail invalid current'})
  await expect(previewMedia({sources: []})).rejects.toHaveProperty('errMsg')
  await expect(previewMedia({sources: [{url: 'javascript:bad'}]})).rejects.toHaveProperty('errMsg')
  expect(old.destroy).not.toHaveBeenCalled()
  await previewMedia({sources, current: 1})
  expect(complete).toHaveBeenCalledTimes(1)
  expect(old.destroy).toHaveBeenCalledTimes(1)
  const latest = ctor.mock.results[1].value
  close()
  expect(latest.destroy).not.toHaveBeenCalled()
  closeMedia()
  closeMedia()
  expect(latest.destroy).toHaveBeenCalledTimes(1)
})
