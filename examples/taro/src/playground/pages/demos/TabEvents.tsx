import { useTabItemTap } from '@tarojs/taro'
import { record } from './history'

export default function TabEvents() {
  useTabItemTap(({ index }) => record('useTabItemTap · ' + index))
  return null
}
