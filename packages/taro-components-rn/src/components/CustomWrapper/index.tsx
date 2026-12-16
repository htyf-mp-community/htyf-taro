import * as React from 'react'
import View from '../View'

export default React.memo(function CustomWrapper (props: React.ComponentProps<typeof View>) {
  return <View {...props} collapsable={false} />
})
