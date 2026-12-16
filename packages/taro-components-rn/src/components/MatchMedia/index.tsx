import * as React from 'react'
import { useWindowDimensions } from 'react-native'
import { matchesMedia, type MediaDescriptor } from '../../query'

export default function MatchMedia (props: React.PropsWithChildren<MediaDescriptor>) {
  const { width, height } = useWindowDimensions()
  return matchesMedia(props, width, height) ? <>{props.children}</> : null
}
