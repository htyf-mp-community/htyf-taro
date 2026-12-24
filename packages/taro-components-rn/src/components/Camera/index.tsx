import { Camera, CameraView, type BarcodeScanningResult, type CameraMountError } from 'expo-camera'
import React, { Component } from 'react'
import { permissionClient } from '../devicePermissions'
import { QueryContext } from '../../query'
import Text from '../Text'
import View from '../View'
import { CameraProps, CameraState } from './PropsType'
import styles from './styles'

const maxZoom = 10
export interface CameraHandle {
  ready(mode: 'video' | 'picture'): Promise<CameraView>
  zoom(value: number): number
  recordingInterrupted?(): void
}

export class _Camera extends Component<CameraProps, CameraState> {
  static contextType = QueryContext
  private get queryScope () { return this.context as React.ContextType<typeof QueryContext> }
  state: CameraState = { hasPermission: null, capture: 'picture', zoom: 0 }
  private readonly access = permissionClient()?.miniProgramPermissions
  private unsubscribe?: () => void
  private revision = 0
  private active = false
  private initialized = false
  private unregister?: () => void
  private waiting?: { resolve(view: CameraView): void, reject(error: Error): void, timer: ReturnType<typeof setTimeout> }
  private expoCameraRef = React.createRef<CameraView>()

  private controller: CameraHandle = {
    recordingInterrupted: () => {
      if (!this.active || !this.permitted()) return
      if (this.props.onStop) this.props.onStop({ type: 'stop', detail: {} } as any)
      else this.onError({ message: 'recording interrupted' })
    },
    ready: async mode => {
      const current = this.expoCameraRef.current
      if (!this.active || !this.permitted() || !current || this.waiting) throw new Error('camera unavailable')
      if (mode === this.state.capture && this.initialized) return current
      return new Promise<CameraView>((resolve, reject) => {
        const timer = setTimeout(() => this.fail(new Error('camera timeout')), 10000)
        this.waiting = { resolve, reject, timer }
        this.setState({ capture: mode })
      })
    },
    zoom: value => {
      if (!this.active || !this.permitted() || !Number.isFinite(value)) throw new Error('invalid zoom')
      const level = Math.max(1, Math.min(value, maxZoom))
      this.setState({ zoom: (level - 1) / (maxZoom - 1) })
      return level
    }
  }

  private fail (error: Error) {
    clearTimeout(this.waiting?.timer)
    this.waiting?.reject(error)
    this.waiting = undefined
  }

  private permitted () {
    return this.state.hasPermission && (!this.access || this.access.allowed('scope.camera'))
  }

  componentDidMount () {
    this.active = true
    this.bindCamera()
    this.unsubscribe = this.access?.subscribe('scope.camera', allowed => {
      if (!this.active) return
      if (allowed) void this.open()
      else {
        ++this.revision
        this.initialized = false
        this.setState({ hasPermission: false, capture: 'picture' })
        this.onError({ message: 'auth deny' })
      }
    })
    void this.open()
  }

  private async open () {
    const revision = ++this.revision
    const current = () => this.active && this.revision === revision
    try {
      if (this.access) {
        await this.access.request('scope.camera', 'camera')
        if (!current()) return
      }
      const { granted } = await Camera.requestCameraPermissionsAsync()
      if (!current()) return
      this.setState({ hasPermission: granted })
      if (!granted) this.onError({ message: 'permission denied' })
    } catch (error) {
      if (current()) {
        this.setState({ hasPermission: false })
        this.onError({ message: error instanceof Error ? error.message : String(error) })
      }
    }
  }

  private bindCamera () {
    this.unregister?.()
    this.unregister = this.queryScope?.registerCamera(this.props.id ?? '', this.controller)
  }

  componentDidUpdate (previous: CameraProps) {
    if (previous.id !== this.props.id) this.bindCamera()
  }

  componentWillUnmount () {
    this.active = false
    ++this.revision
    this.unsubscribe?.()
    this.unregister?.()
    this.fail(new Error('camera unmounted'))
  }

  onError = ({ message }: CameraMountError) => {
    this.fail(new Error(message))
    this.props.onError?.({ detail: { errMsg: message } } as any)
  }

  onInitDone = () => {
    const view = this.expoCameraRef.current
    if (!view || !this.active || !this.permitted()) return
    clearTimeout(this.waiting?.timer)
    this.waiting?.resolve(view)
    this.waiting = undefined
    if (this.initialized) return
    this.initialized = true
    const event = { detail: { maxZoom } } as any
    this.props.onInitDone?.(event)
    this.props.onReady?.(event)
  }

  onScanCode = (event: BarcodeScanningResult) => {
    if (!this.active || !this.permitted()) return
    this.props.onScanCode?.({ ...event, detail: {
      result: event.data, fullResult: event.data, type: event.type, rawData: event.raw ?? '', charSet: 'UTF-8'
    } } as any)
  }

  render () {
    const { hasPermission, capture, zoom } = this.state
    const { devicePosition, style, mode, flash } = this.props
    if (hasPermission === null) return <View />
    if (!hasPermission) return <Text>No access to camera</Text>
    return <CameraView key={capture} ref={this.expoCameraRef} mode={capture} zoom={zoom}
      facing={devicePosition === 'front' ? 'front' : 'back'} flash={flash}
      onMountError={this.onError} onCameraReady={this.onInitDone}
      onBarcodeScanned={mode === 'scanCode' ? this.onScanCode : undefined}
      style={[styles.camera, style]} />
  }
}

export default _Camera
