import { playgroundPages } from './playground/routes'
import { tabs } from './playground/tabs'

/** 由 Taro 管理底部菜单和页面栈。 */
export default {
  pages: playgroundPages,
  workers: { path: 'workers', isSubpackage: true },
  requiredPrivateInfos: ['choosePoi', 'getLocation', 'onLocationChange', 'startLocationUpdate'],
  subPackages: [{ root: 'catalog', pages: [] }],
  window: { navigationBarTitleText: 'Taro Playground', navigationBarBackgroundColor: '#ffffff', navigationBarTextStyle: 'black', backgroundTextStyle: 'light' },
  tabBar: { custom: false, color: '#333333', selectedColor: '#6190E8', list: tabs },
  htyf: { useNativeStack: true }
}
