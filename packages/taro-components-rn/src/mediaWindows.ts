export type LiveFrame = { tempImagePath: string, width: string, height: string }
export interface LiveHandle {
  play(): void
  pause(): void
  resume(): void
  stop(): void
  mute(): void
  fullScreen(enter: boolean, direction?: number): void
  picture(enter: boolean): void
  snapshot(quality: 'raw' | 'compressed'): Promise<LiveFrame>
  visible(value: boolean): void
}

// Several page scopes belong to one runtime. Keep the window owner, so an old
// native stop or page unload cannot accidentally close a newer picture.
export class MediaWindows {
  private owner?: object
  private leave?: () => void

  set (owner: object, active: boolean, leave?: () => void) {
    if (!active && this.owner !== owner) return
    const previous = this.owner !== owner ? this.leave : undefined
    this.owner = active ? owner : undefined
    this.leave = active ? leave : undefined
    previous?.()
  }

  active () {
    return !!this.owner
  }
}

export interface PusherHandle {
  command(name: string, value?: number): Promise<object>
  visible(value: boolean): void
}

export class PagePlayers {
  private pushers = new Set<PusherHandle>()

  registerPusher (handle: PusherHandle) {
    if (this.disposed) return () => {}
    this.pushers.add(handle)
    if (!this.shown || this.pushers.size > 1) {
      for (const pusher of this.pushers) pusher.visible(false)
    }
    return () => {
      this.pushers.delete(handle)
      if (this.shown && this.pushers.size === 1) this.pushers.forEach(pusher => pusher.visible(true))
    }
  }

  publisher () {
    if (!this.shown || this.disposed) throw Error('inactive page')
    if (this.pushers.size !== 1) throw Error('expected one live-pusher on this page')
    return this.pushers.values().next().value!
  }

  private players = new Map<LiveHandle, string>()
  private pictures = new Set<object>()
  private shown = true
  private disposed = false
  windows = new MediaWindows()

  register (id: string, handle: LiveHandle) {
    if (this.disposed) return () => {}
    this.players.set(handle, id)
    if (!this.shown) handle.visible(false)
    return () => { this.players.delete(handle) }
  }

  locate (id: string) {
    return () => {
      for (const [player, key] of this.players) {
        if (id && id === key) return player
      }
      throw new Error('live-player component not found')
    }
  }

  picture (owner: object, active: boolean, leave?: () => void) {
    if (this.disposed) return
    if (active) this.pictures.add(owner)
    else this.pictures.delete(owner)
    this.windows.set(owner, active, leave)
  }

  visible (value: boolean) {
    if (this.shown === value) return
    this.shown = value
    for (const player of this.players.keys()) player.visible(value)
    for (const pusher of this.pushers) pusher.visible(value && this.pushers.size === 1)
  }

  dispose () {
    this.disposed = true
    for (const owner of this.pictures) this.windows.set(owner, false)
    this.pictures.clear()
    this.players.clear()
    this.pushers.forEach(pusher => pusher.visible(false))
    this.pushers.clear()
  }
}
