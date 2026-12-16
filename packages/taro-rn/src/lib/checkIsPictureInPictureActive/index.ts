import { hasMediaWindow } from '@htyf-mp/taro-runtime-rn'

export function checkIsPictureInPictureActive () {
  return hasMediaWindow()
}
