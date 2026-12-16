import { forwardRef, useImperativeHandle, useState } from 'react'
import Taro, { useDidShow } from '@tarojs/taro'
import { View, Text } from '@tarojs/components'
import { tabs } from '../playground/tabs'

interface Bar {
  select: (path: string) => void
}

// Set tabBar.custom to true in app.config.ts to use this bar on the five tab pages.
const CustomTabBar = forwardRef<Bar>(function CustomTabBar (_, ref) {
  const [active, select] = useState(() => Taro.getCurrentInstance().router?.path?.replace(/^\//, '') ?? '')
  useImperativeHandle(ref, () => ({ select }), [])
  useDidShow(() => {
    const { page, router } = Taro.getCurrentInstance()
    if (router?.path) Taro.getTabBar<Bar>(page)?.select(router.path.replace(/^\//, ''))
  })
  const { screenHeight, safeArea } = Taro.getWindowInfo()
  const paddingBottom = safeArea ? Math.max(0, screenHeight - safeArea.bottom) : 0
  return <View id='playground-custom-tabs' style={{
    display: 'flex', flexDirection: 'row', backgroundColor: '#ffffff',
    borderTopWidth: 1, borderTopColor: '#e6ebf2', paddingBottom
  }}>
    {tabs.map(({ pagePath, text }) => {
      const selected = pagePath === active
      return <View key={pagePath} style={{ flex: 1, alignItems: 'center', paddingTop: 8, paddingBottom: 8 }}
        onClick={() => { if (!selected) void Taro.switchTab({ url: '/' + pagePath }) }}>
        <Text style={{
          fontSize: 14, fontWeight: selected ? '600' : '400', color: selected ? '#154791' : '#46556a',
          paddingLeft: 12, paddingRight: 12, paddingTop: 8, paddingBottom: 8,
          borderRadius: 12, backgroundColor: selected ? '#e8f1ff' : 'transparent'
        }}>{text}</Text>
      </View>
    })}
  </View>
})

export default CustomTabBar
