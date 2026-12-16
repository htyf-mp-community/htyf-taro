import { withHost } from '../../utils/host'
import { authorize as local } from '../permission'

export const authorize = withHost('authorize', local)
