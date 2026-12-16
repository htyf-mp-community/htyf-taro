import { withHost } from '../../utils/host'
import { onKeyboardHeightChange as local } from '../keyboard'

export const onKeyboardHeightChange = withHost('onKeyboardHeightChange', local)
