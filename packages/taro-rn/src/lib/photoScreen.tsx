import * as React from 'react'
import RootSiblings from 'react-native-root-siblings'
import { openPhoto, PhotoEditor, type Photo, type PhotoEdit } from '@htyf-mp/taro-runtime-rn'
import { LocalModal } from './LocalModal'
import { invoke } from '../utils/result'

type Output = { tempFilePath: string }
let active: (() => void) | undefined
export function closePhotoEditor () { active?.() }

function present (src: string, ratio?: Taro.cropImage.Option['cropScale']) {
  return new Promise<Output>((resolve, reject) => {
    if (active) return reject(new Error('image editor already open'))
    let modal: RootSiblings | undefined
    let photo: Photo | undefined
    function finish (error?: unknown, value?: Output) {
      if (active !== cancel) return
      active = undefined
      try { modal?.destroy() } finally {
        photo?.release()
        if (value) resolve(value)
        else reject(error)
      }
    }
    const cancel = () => finish(new Error('cancel'))
    const confirm = (edit: PhotoEdit) => {
      if (active !== cancel || !photo) return
      try { finish(undefined, photo.save(edit)) } catch (error) { finish(error) }
    }
    active = cancel
    void openPhoto(src, ratio).then(document => {
      if (active !== cancel) { document.release(); return }
      photo = document
      modal = new RootSiblings(<LocalModal visible onRequestClose={cancel}>
        <PhotoEditor photo={document} cancel={cancel} confirm={confirm} fail={finish} />
      </LocalModal>)
    }).catch(error => finish(error))
  })
}

export function cropImage (options: Taro.cropImage.Option) {
  return invoke('cropImage', options, () => {
    if (!options?.cropScale) throw new Error('invalid cropScale')
    return present(options.src, options.cropScale)
  })
}

export function editImage (options: Taro.editImage.Option) {
  return invoke('editImage', options, () => present(options?.src))
}
