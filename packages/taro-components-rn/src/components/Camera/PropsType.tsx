import { CameraProps as _CameraProps } from '@tarojs/components/types/Camera'
import { StyleProp, ViewProps } from 'react-native'

import type { FlashMode } from 'expo-camera'

export interface CameraState {
  hasPermission: boolean | null
  capture: 'picture' | 'video'
  zoom: number
}
// @ts-ignore
export interface CameraProps extends _CameraProps {
  ratio?: string
  style?: StyleProp<ViewProps> | any
  flash?: FlashMode
}
