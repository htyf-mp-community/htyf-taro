import { createAlbumApi } from './album'
import { files } from './file'
import { createMediaApi } from './mediaPicker'

import { showActionSheet } from './showActionSheet'

export const picker = createMediaApi(async itemList => {
  try { return (await showActionSheet({ itemList })).tapIndex } catch { return undefined }
}, path => files().allowTemp(path))

export const album = createAlbumApi(path => path)
