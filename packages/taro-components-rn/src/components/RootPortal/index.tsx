import * as React from 'react'
import { RootSiblingPortal } from 'react-native-root-siblings'
import { QueryContext } from '../../query'

export default function RootPortal ({ enable = true, children }: React.PropsWithChildren<{ enable?: boolean }>) {
  const scope = React.useContext(QueryContext)
  if (!enable) return <>{children}</>
  return <RootSiblingPortal><QueryContext.Provider value={scope}>{children}</QueryContext.Provider></RootSiblingPortal>
}
