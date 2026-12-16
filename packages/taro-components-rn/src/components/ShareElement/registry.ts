import type { View } from 'react-native'
import type { Frame, MotionProps } from './motion'

export type Element = {
  node: React.RefObject<View | null>
  options: () => MotionProps
  hide: (value: boolean) => void
  frame: (value: Frame) => unknown
}

// A key is eligible only when exactly one transformed node owns it on each side.
export class Elements {
  private keys = new Map<string, Set<Element>>()
  register (key: string, element: Element) {
    const owners = this.keys.get(key) ?? new Set<Element>()
    owners.add(element)
    this.keys.set(key, owners)
    return () => {
      owners.delete(element)
      if (!owners.size && this.keys.get(key) === owners) this.keys.delete(key)
    }
  }

  get (key: string) {
    const entries = this.keys.get(key)
    return entries?.size === 1 ? entries.values().next().value : undefined
  }

  pairs (other: Elements) {
    const result: { key: string, page: Element, panel: Element }[] = []
    for (const key of this.keys.keys()) {
      const page = this.get(key), panel = other.get(key)
      if (page && panel) result.push({ key, page, panel })
    }
    return result
  }

  clear () { this.keys.clear() }
}

export class PageLayers extends Elements {
  private active?: () => void
  claim (close: () => void) {
    if (this.active && close !== this.active) return
    this.active = close
    return () => { if (this.active === close) this.active = undefined }
  }

  back () {
    if (!this.active) return false
    this.active()
    return true
  }

  clear () {
    this.active = undefined
    super.clear()
  }
}
