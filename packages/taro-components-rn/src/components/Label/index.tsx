import * as React from 'react'
import { QueryContext } from '../../query'

import View from '../View'
import { LabelProps } from './PropsType'

class _Label extends React.Component<LabelProps> {
  static contextType = QueryContext
  hadFoundValidWidget = false
  $validWidget: any = null

  findValidWidget = (children: React.ReactNode): React.ReactNode => {
    if (this.hadFoundValidWidget) return children

    return React.Children.toArray(children).map((child: any) => {
      if (!child.type) return child

      const childTypeName = child.type.displayName
      if (
        !this.hadFoundValidWidget &&
        (childTypeName === '_Checkbox' ||
          childTypeName === '_Button' ||
          childTypeName === '_Radio' ||
          childTypeName === '_Switch')
      ) {
        this.hadFoundValidWidget = true
        return React.cloneElement(
          child,
          {
            ...child.props,
            ref: (vw: React.ReactNode) => {
              this.$validWidget = vw
            }
          },
          child.props.children
        )
      }
      return React.cloneElement(child, { ...child.props }, this.findValidWidget(child.props.children))
    })
  }

  onPress = (): void => {
    if (this.props.for) {
      const scope = this.context as React.ContextType<typeof QueryContext>
      scope?.pressLabelTarget?.(this.props.for)
      return
    }
    this.$validWidget && this.$validWidget._simulateNativePress?.()
  }

  render (): React.ReactNode {
    const { children, style } = this.props

    const mapChildren = this.props.for ? children : this.findValidWidget(children)
    // Prepare for next rerender
    this.hadFoundValidWidget = false

    return (
      <View
        onClick={this.onPress}
        style={style}
      >
        {mapChildren}
      </View>
    )
  }
}

export default _Label
