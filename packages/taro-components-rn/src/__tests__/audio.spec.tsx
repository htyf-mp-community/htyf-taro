import * as React from 'react'
import { fireEvent, render } from '@testing-library/react-native'
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio'
import Audio from '../components/Audio'
import { QueryContext, QueryScope } from '../query'

jest.mock('expo-audio', () => ({ useAudioPlayer: jest.fn(), useAudioPlayerStatus: jest.fn() }))

it('binds an audio id only in its own page and releases it when unmounted', () => {
  const scope = new QueryScope()
  const controller = scope.audioContext('song')
  const player = { play: jest.fn(), pause: jest.fn(), replace: jest.fn(), seekTo: jest.fn(async () => {}) }
  ;(useAudioPlayer as jest.Mock).mockReturnValue(player)
  const status = useAudioPlayerStatus as jest.Mock
  status.mockReturnValue({ playing: false })
  const onPlay = jest.fn(), onTime = jest.fn(), onEnded = jest.fn()
  const ui = () => <QueryContext.Provider value={scope}>
    <Audio id='song' controls loop muted onPlay={onPlay} onTimeUpdate={onTime} onEnded={onEnded} />
  </QueryContext.Provider>
  const screen = render(ui())
  fireEvent.press(screen.getByLabelText('播放'))
  expect(player.play).toHaveBeenCalledTimes(1)
  expect(player).toMatchObject({ muted: true, loop: true })
  controller.setSrc('demo.mp3')
  controller.seek(10)
  expect(player.replace).toHaveBeenCalledWith('demo.mp3')
  expect(player.seekTo).toHaveBeenCalledWith(10)
  status.mockReturnValue({ playing: true, isLoaded: true, currentTime: 10, duration: 24 })
  screen.rerender(ui())
  expect(onPlay).toHaveBeenCalledTimes(1)
  expect(onTime.mock.calls[0][0].detail).toEqual({ currentTime: 10, duration: 24 })
  status.mockReturnValue({ playing: false, didJustFinish: true })
  screen.rerender(ui())
  expect(onEnded).toHaveBeenCalledTimes(1)
  expect(() => new QueryScope().audioContext('song').play()).toThrow(/not found/)
  screen.unmount()
  expect(() => controller.play()).toThrow(/not found/)
})
