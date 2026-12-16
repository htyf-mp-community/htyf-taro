import { withHost } from '../../utils/host'
import { offKeyboardHeightChange as local } from '../keyboard'

export const offKeyboardHeightChange = withHost('offKeyboardHeightChange', local)
