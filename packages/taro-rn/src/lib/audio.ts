import { withHost } from '../utils/host'
import { createAudioSession } from './audioContext'
import { files } from './file'

const audio = createAudioSession(path => files().uploadPath(path))
export const createInnerAudioContext = withHost('createInnerAudioContext', audio.api.createInnerAudioContext)
export const playVoice = withHost('playVoice', audio.api.playVoice)
export const pauseVoice = withHost('pauseVoice', audio.api.pauseVoice)
export const stopVoice = withHost('stopVoice', audio.api.stopVoice)
export const setInnerAudioOption = withHost('setInnerAudioOption', audio.api.setInnerAudioOption)
