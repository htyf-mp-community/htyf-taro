import * as React from 'react'
import { StyleSheet, type StyleProp, type TextStyle } from 'react-native'

// This module is bundled separately for each mini program. Keep native font
// aliases private to the app (global) or to the page instance that requested one.
type Face = { family: string, style?: string, weight?: string }
function key ({ family, style, weight }: Face) {
  return JSON.stringify([family, style === 'oblique' ? 'italic' : style || 'normal',
    weight === 'bold' ? '700' : weight === 'normal' || !weight ? '400' : weight])
}

export class FontRegistry {
  private faces = new Map<string, string>()
  private listeners = new Set<() => void>()
  closed = false
  subscribe = (fn: () => void) => {
    this.listeners.add(fn)
    return () => { this.listeners.delete(fn) }
  }
  lookup (face: Face) {
    return this.faces.get(key(face)) ?? this.faces.get(key({ family: face.family }))
  }
  register (face: Face, alias: string) {
    if (this.closed) throw new Error('font scope released')
    this.faces.set(key(face), alias)
    this.listeners.forEach(fn => fn())
  }
  dispose () {
    this.closed = true
    this.faces.clear()
    this.listeners.clear()
  }
}
export const appFonts = new FontRegistry()

export function useRuntimeFont<T> (style: T, page?: FontRegistry) {
  const flat = StyleSheet.flatten(style as StyleProp<TextStyle>)
  const family = flat?.fontFamily
  const subscribe = React.useCallback((fn: () => void) => {
    if (!family) return () => {}
    const unbind = page?.subscribe(fn)
    const global = appFonts.subscribe(fn)
    return () => { unbind?.(); global() }
  }, [family, page])
  const get = () => {
    if (!family) return undefined
    const face = { family, style: flat.fontStyle, weight: String(flat.fontWeight || 'normal') }
    return page?.lookup(face) ?? appFonts.lookup(face)
  }
  const fontFamily = React.useSyncExternalStore(subscribe, get, get)
  return fontFamily ? [style, { fontFamily }] : style
}

let readImage: ((url: string) => string) | undefined
export function installImageReader (reader: (url: string) => string) {
  readImage = reader
  return () => { if (readImage === reader) readImage = undefined }
}
export function resolveImageSource (url: string) {
  if (typeof url !== 'string' || !url.startsWith('wxfile://buffer/')) return url
  if (!readImage) throw new Error('buffer URL service unavailable')
  return readImage(url)
}
