import PrivacyPrompt from './playground/pages/demos/PrivacyPrompt'
import { useLaunch, useError, useUnhandledRejection, usePageNotFound } from '@tarojs/taro'
import { record } from './playground/pages/demos/history'
import type { PropsWithChildren } from 'react'

if (process.env.TARO_ENV === 'weapp') require('./layout.weapp.scss')

/** Playground 示例入口，页面与生命周期由 HTYF Taro 管理。 */
export default function App({ children }: PropsWithChildren) {
  useLaunch(() => record('useLaunch'))
  useError(() => record('useError'))
  useUnhandledRejection(() => record('useUnhandledRejection'))
  usePageNotFound(() => record('usePageNotFound'))
  return <>{children}<PrivacyPrompt /></>
}
