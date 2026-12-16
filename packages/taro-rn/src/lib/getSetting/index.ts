import { withHost } from '../../utils/host'
import { getSetting as local } from '../permission'

export const getSetting = withHost('getSetting', local)
