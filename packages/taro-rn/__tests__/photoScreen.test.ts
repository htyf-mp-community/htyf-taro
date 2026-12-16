import RootSiblings from 'react-native-root-siblings'
import { openPhoto } from '@htyf-mp/taro-runtime-rn'
import { cropImage, editImage, closePhotoEditor } from '../src/lib/photoScreen'

jest.mock('react-native-root-siblings', () => jest.fn().mockImplementation(() => ({ destroy: jest.fn() })))
jest.mock('@htyf-mp/taro-runtime-rn', () => ({ PhotoEditor: 'Editor', openPhoto: jest.fn() }))
const src = 'wxfile://usr/a.png'
const document = { release: jest.fn(), save: jest.fn(() => ({tempFilePath: 'wxfile://tmp/edited.png'})) }
const open = openPhoto as jest.Mock
const modal = RootSiblings as unknown as jest.Mock
beforeEach(() => { open.mockResolvedValue(document) })
afterEach(() => { closePhotoEditor(); jest.clearAllMocks() })

it('commits exactly one file and completes after success, even on repeated taps', async () => {
  const order: string[] = []
  const pending = cropImage({src, cropScale: '3:4', success: v => order.push(v.tempFilePath), complete: v => order.push(v.errMsg)})
  await Promise.resolve()
  expect(open).toHaveBeenCalledWith(src, '3:4')
  const editor = modal.mock.calls[0][0].props.children.props
  editor.confirm({ zoom: 1.5 })
  editor.confirm({ zoom: 2 })
  editor.cancel()
  await expect(pending).resolves.toEqual({errMsg: 'cropImage:ok', tempFilePath: 'wxfile://tmp/edited.png'})
  expect(order).toEqual(['wxfile://tmp/edited.png', 'cropImage:ok'])
  expect(document.save).toHaveBeenCalledTimes(1)
  expect(document.release).toHaveBeenCalledTimes(1)
  expect(modal.mock.results[0].value.destroy).toHaveBeenCalledTimes(1)
})

it('rejects conflicts, leaves the first editor active, and treats Back as cancellation', async () => {
  const fail = jest.fn(), complete = jest.fn()
  const pending = editImage({src, fail, complete})
  await expect(editImage({src})).rejects.toEqual({errMsg: 'editImage:fail image editor already open'})
  const close = modal.mock.calls[0][0].props.onRequestClose
  close()
  await expect(pending).rejects.toEqual({errMsg: 'editImage:fail cancel'})
  expect(fail).toHaveBeenCalledTimes(1)
  expect(complete).toHaveBeenCalledWith(fail.mock.calls[0][0])
  expect(document.save).not.toHaveBeenCalled()
  expect(document.release).toHaveBeenCalledTimes(1)
})

it('releases a decoded image arriving after shutdown without opening another modal', async () => {
  let resolve!: (value: typeof document) => void
  open.mockReturnValueOnce(new Promise(done => { resolve = done }))
  const pending = cropImage({src, cropScale: '1:1'})
  closePhotoEditor()
  await expect(pending).rejects.toMatchObject({errMsg: 'cropImage:fail cancel'})
  resolve(document)
  await Promise.resolve()
  expect(document.release).toHaveBeenCalledTimes(1)
  expect(modal).not.toHaveBeenCalled()
})

it('surfaces decoder errors and write failures and allows the next operation', async () => {
  open.mockRejectedValueOnce(new Error('invalid canvas image'))
  await expect(editImage({src})).rejects.toEqual({errMsg: 'editImage:fail invalid canvas image'})
  document.save.mockImplementationOnce(() => { throw new Error('write failed') })
  const pending = editImage({src})
  await Promise.resolve()
  modal.mock.calls[0][0].props.children.props.confirm({})
  await expect(pending).rejects.toEqual({errMsg: 'editImage:fail write failed'})
  expect(document.release).toHaveBeenCalledTimes(1)
})
