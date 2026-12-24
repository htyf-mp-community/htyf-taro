import { render } from '@testing-library/react-native'
import { createVideoPlayer } from 'expo-video'
import * as React from 'react'

import Video from '../components/Video'

jest.mock('expo-video', () => {
  const React = require('react')
  const { View } = require('react-native')
  return {
    createVideoPlayer: jest.fn(() => ({
      addListener: jest.fn(() => ({ remove: jest.fn() })),
      play: jest.fn(),
      pause: jest.fn(),
      release: jest.fn(),
      playing: false,
      status: 'readyToPlay',
    })),
    VideoView: React.forwardRef((props, ref) => {
      React.useImperativeHandle(ref, () => ({ enterFullscreen: async () => {}, exitFullscreen: async () => {} }))
      return React.createElement(View, { ...props, testID: 'video-view' })
    }),
  }
})

describe('Video', () => {
  const videoOpts = {
    src: 'http://wxsnsdy.tc.qq.com/105/20210/snsdyvideodownload?filekey=30280201010421301f0201690402534804102ca905ce620b1241b726bc41dcff44e00204012882540400&bizid=1023&hy=SH&fileparam=302c020101042530230204136ffd93020457e3c4ff02024ef202031e8d7f02030f42400204045a320a0201000400',
    controls: true,
    autoplay: false,
    poster: 'http://misc.aotu.io/booxood/mobile-video/cover_900x500.jpg',
    initialTime: 30,
    id: 'video',
    loop: false,
    muted: false
  }

  it('render Video', () => {
    const { getByTestId } = render(<Video {...videoOpts} />)
    expect(getByTestId('video-view')).toBeTruthy()
    expect(createVideoPlayer).toHaveBeenCalledWith({ uri: videoOpts.src })
  })
})

it('keeps identical video ids in separate pages and reports progress in seconds', () => {
  const { QueryContext, QueryScope } = require('../query')
  const { act } = require('@testing-library/react-native')
  const first = new QueryScope()
  const second = new QueryScope()
  const progress = jest.fn()
  const mounted = render(<QueryContext.Provider value={first}>
    <Video id='intro' src='clip.mp4' onTimeUpdate={progress} />
  </QueryContext.Provider>)
  const player = (createVideoPlayer as jest.Mock).mock.results.at(-1).value
  const locate = first.videoLocator('intro')
  locate().seek(4.2)
  expect(player.currentTime).toBe(4.2)
  player.duration = 20
  player.playing = true
  const tick = player.addListener.mock.calls.find(([name]) => name === 'timeUpdate')[1]
  act(() => tick())
  expect(progress.mock.calls[0][0].detail).toEqual({ currentTime: 4.2, duration: 20 })
  expect(player.pause).not.toHaveBeenCalled()
  expect(() => second.videoLocator('intro')()).toThrow(/not found/)
  mounted.unmount()
  expect(() => locate()).toThrow(/not found/)
  expect(player.release).toHaveBeenCalledTimes(1)
})

it('tracks native picture events only after confirmation and cleans up on unmount', () => {
  const { QueryContext, QueryScope } = require('../query')
  const scope = new QueryScope()
  const enter = jest.fn()
  const leave = jest.fn()
  const screen = render(<QueryContext.Provider value={scope}>
    <Video src='video.mp4' pictureInPictureMode='push' onEnterPictureInPicture={enter} onLeavePictureInPicture={leave} />
  </QueryContext.Provider>)
  const view = screen.getByTestId('video-view').props
  expect(view.allowsPictureInPicture).toBe(true)
  expect(scope.players.windows.active()).toBe(false)
  view.onPictureInPictureStart()
  view.onPictureInPictureStart()
  expect(scope.players.windows.active()).toBe(true)
  expect(enter).toHaveBeenCalledTimes(1)
  view.onPictureInPictureStop()
  expect(leave).toHaveBeenCalledTimes(1)
  expect(scope.players.windows.active()).toBe(false)
  view.onPictureInPictureStart()
  screen.unmount()
  expect(scope.players.windows.active()).toBe(false)
  view.onPictureInPictureStart()
  expect(scope.players.windows.active()).toBe(false)
})

it('uses the requested orientation for one fullscreen session and restores the prop on exit', () => {
  const { QueryContext, QueryScope } = require('../query')
  const { act } = require('@testing-library/react-native')
  const scope = new QueryScope()
  const change = jest.fn()
  const mounted = render(<QueryContext.Provider value={scope}>
    <Video src='clip.mp4' id='clip' direction={-90} onFullscreenChange={change} />
  </QueryContext.Provider>)
  const view = () => mounted.getByTestId('video-view').props
  const ctx = scope.videoLocator('clip')()
  for (const [direction, orientation] of [[90, 'landscapeLeft'], [0, 'portraitUp'], [-90, 'landscapeRight']] as const) {
    act(() => ctx.fullScreen(true, direction))
    expect(view().fullscreenOptions.orientation).toBe(orientation)
    act(() => view().onFullscreenEnter())
    expect(change.mock.calls.at(-1)[0].detail.direction).toBe(direction ? 'horizontal' : 'vertical')
    act(() => view().onFullscreenExit())
    expect(view().fullscreenOptions.orientation).toBe('landscapeRight')
  }
  mounted.unmount()
})
