import { createContext } from 'react'

// Supply the closest card only for the duration of a real click callback.
export const OpenTap = createContext<(callback: () => void) => void>(callback => callback())
