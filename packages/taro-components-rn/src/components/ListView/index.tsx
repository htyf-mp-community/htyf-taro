import * as React from 'react'
import View from '../View'

export type ListProps = React.ComponentProps<typeof View> & { padding?: [number, number, number, number] }
export function contentInsets ([paddingTop, paddingRight, paddingBottom, paddingLeft]: NonNullable<ListProps['padding']> = [0, 0, 0, 0]) {
  return { paddingTop, paddingRight, paddingBottom, paddingLeft }
}

export default function ListView ({ padding, style, ...props }: ListProps) {
  return <View {...props} style={[{ flexDirection: 'column' }, contentInsets(padding), style]} />
}
