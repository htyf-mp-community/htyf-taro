import { withHost } from '../../utils/host'
import { hideKeyboard as local } from '../keyboard'

export const hideKeyboard = withHost('hideKeyboard', local)
