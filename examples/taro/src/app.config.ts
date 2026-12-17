import { playgroundPages } from './playground/routes'
import { tabs } from './playground/tabs'

/** 由 Taro 管理底部菜单和页面栈。 */
export default {
  pages: playgroundPages,
  // 独立 RN 包内联 Worker，HTYF 微应用保留按需分包。
  workers: { path: 'workers', isSubpackage: process.env.HTYF_STANDALONE !== '1' },
  requiredPrivateInfos: ['chooseLocation', 'getFuzzyLocation', 'choosePoi', 'getLocation', 'onLocationChange', 'startLocationUpdate'],
  subPackages: [{ root: 'catalog', pages: [] }],
  window: { navigationBarTitleText: 'Taro Playground', navigationBarBackgroundColor: '#ffffff', navigationBarTextStyle: 'black', backgroundTextStyle: 'light' },
  tabBar: { custom: false, color: '#52627c', selectedColor: '#3159cf', list: tabs },
  // 连续从分享入口切页时，iOS 的原生导航栏可能阻塞无障碍快照。
  htyf: { useNativeStack: false }
}
