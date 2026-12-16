import { hostClient } from '../../utils/host'

export function getMenuButtonBoundingClientRect (): Taro.getMenuButtonBoundingClientRect.Rect {
  return hostClient()?.getMenuButtonBoundingClientRect?.() ??
    { top: 0, left: 0, bottom: 0, right: 0, width: 0, height: 0 }
}
