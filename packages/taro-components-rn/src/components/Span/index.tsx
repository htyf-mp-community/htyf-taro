import Text from '../Text'
import type { TextProps } from '../Text/PropsType'

// Nested RN Text preserves inline layout and inherits parent typography.
export default function Span (props: TextProps) { return <Text {...props} /> }
