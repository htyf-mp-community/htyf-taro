import { getVideoLocator } from '@htyf-mp/taro-runtime-rn'
import { invoke } from '../../utils/result'

export function createVideoContext (id: string): Taro.VideoContext {
  const locate = getVideoLocator(id)
  return {
    play: () => locate().play(),
    pause: () => locate().pause(),
    stop: () => locate().stop(),
    seek: seconds => {
      if (!Number.isFinite(seconds) || seconds < 0) throw new Error('seek:fail invalid position')
      locate().seek(seconds)
    },
    playbackRate: rate => locate().playbackRate(rate),
    requestFullScreen: (options = {}) => {
      const direction = options.direction
      if (direction != null && direction !== 0 && direction !== 90 && direction !== -90) {
        throw new Error('requestFullScreen:fail invalid direction')
      }
      locate().fullScreen(true, direction)
    },
    exitFullScreen: () => locate().fullScreen(false),
    showStatusBar: () => locate().statusBar(false),
    hideStatusBar: () => locate().statusBar(true),
    requestBackgroundPlayback: () => locate().background(true),
    exitBackgroundPlayback: () => locate().background(false),
    sendDanmu: message => locate().sendDanmu(message),
    exitPictureInPicture: (opts = {}) => invoke('exitPictureInPicture', opts, async () => {
      await locate().exitPictureInPicture()
      return {}
    })
  }
}
