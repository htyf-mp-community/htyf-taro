import { useEffect } from 'react'
import {
  setNavigationBarColor, setNavigationBarTitle,
  showNavigationBarLoading, hideNavigationBarLoading
} from '@htyf-mp/taro-router-rn'

interface Props {
  title?: string
  loading?: boolean
  frontColor?: string
  backgroundColor?: string
}

export default function NavigationBar ({ title, loading, frontColor, backgroundColor }: Props) {
  useEffect(() => {
    if (title != null) void setNavigationBarTitle({ title }).catch(console.error)
  }, [title])
  useEffect(() => {
    if (frontColor || backgroundColor) {
      void setNavigationBarColor({
        backgroundColor: backgroundColor ?? '#ffffff', frontColor: frontColor ?? '#000000'
      }).catch(console.error)
    }
  }, [frontColor, backgroundColor])
  useEffect(() => {
    if (loading == null) return
    if (loading) {
      void showNavigationBarLoading().catch(console.error)
      return () => { void hideNavigationBarLoading().catch(console.error) }
    }
    void hideNavigationBarLoading().catch(console.error)
  }, [loading])
  return null
}
