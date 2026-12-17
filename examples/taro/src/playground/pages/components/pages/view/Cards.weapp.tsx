import { useState } from 'react'
import { View, Text, Button } from '@tarojs/components'

// The HTYF catalog is a native asynchronous component package. Render locally on WeChat.
export default function Cards() {
  const [expanded, setExpanded] = useState(false)
  const [loaded, setLoaded] = useState(false)
  return <View className='components-page__body-example example'>
    <Text>服务卡片</Text>
    <Button onClick={() => setExpanded(!expanded)}>{expanded ? '收起说明' : '查看说明'}</Button>
    {expanded && <Text>微信示例在本页展示取件信息。</Text>}
    <Button onClick={() => setLoaded(!loaded)}>{loaded ? '收起取件卡' : '查看取件卡'}</Button>
    {loaded && <View>取件柜已就绪 · A07，请到一楼服务台取件</View>}
  </View>
}
