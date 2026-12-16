import { withHost } from '../../utils/host'
import { callbackManager, removeListener } from '../window'

/**
 * 取消监听窗口尺寸变化事件
 * @param {(size: WindowResizeParam) => void} callback 窗口尺寸变化事件的回调函数
 */
export const offWindowResize = withHost('offWindowResize', (callback?: Taro.onWindowResize.Callback): void => {
  if (callback) callbackManager.remove(callback)
  else callbackManager.clear()
  if (callbackManager.count() === 0) {
    removeListener()
  }
})
