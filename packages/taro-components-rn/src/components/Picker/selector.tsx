import AntPicker from '@ant-design/react-native/lib/picker'
import * as React from 'react'

import { noop } from '../../utils'
import { options } from './options'
import { SelectorProps, SelectorState } from './PropsType'

export default class Selector extends React.Component<SelectorProps, SelectorState> {
  static defaultProps = {
    range: [],
  }

  state: any = {
    pRange: [],
    range: [],
    value: 0,
    pValue: '',
    isInOnChangeUpdate: false
  }

  dismissByOk = false

  static getDerivedStateFromProps (nextProps: SelectorProps, lastState: SelectorState): SelectorState | null {
    let ret: any = null
    if (nextProps.range !== lastState.pRange || nextProps.rangeKey !== lastState.pRangeKey) {
      ret = {
        pRange: nextProps.range,
        pRangeKey: nextProps.rangeKey,
        range: options(nextProps.range, nextProps.rangeKey)
      }
    }

    // eslint-disable-next-line eqeqeq
    const isControlled = nextProps.value != undefined
    if (isControlled) {
      if (nextProps.value !== lastState.pValue) {
        // 受控更新
        ret ||= {}
        ret.value = nextProps.value
        ret.pValue = nextProps.value
      } else if (lastState.isInOnChangeUpdate && nextProps.value !== lastState.value) {
        // 受控还原
        ret ||= {}
        ret.isInOnChangeUpdate = false
        ret.value = nextProps.value
      }
    } else if (lastState.pValue !== nextProps.value) {
      // 初次更新才设置 defaultValue
      ret ||= {}
      ret.pValue = nextProps.value
      ret.value = nextProps.defaultValue ?? 0
    }

    return ret
  }

  onChange = (values: any[]): void => {
    const { onChange = noop } = this.props
    const value = this.state.range[values[0]]?.value ?? 0
    onChange({ detail: { value } })
    this.setState({ value, isInOnChangeUpdate: true })
  }

  onOk = (): void => {
    this.dismissByOk = true
  }

  onVisibleChange = (visible: boolean): void => {
    if (!visible && !this.dismissByOk) {
      const { onCancel = noop } = this.props
      onCancel()
    }
    this.dismissByOk = false
  }

  render (): React.ReactNode {
    const {
      children,
      disabled,
      itemStyle,
      indicatorStyle,
    } = this.props
    const {
      range,
      value,
    } = this.state

    const selected: any = range[value]

    return (
      // @ts-ignore
      <AntPicker
        data={range}
        value={[selected && selected.value]}
        cols={1}
        itemStyle={itemStyle}
        indicatorStyle={indicatorStyle}
        onChange={this.onChange}
        onOk={this.onOk}
        onVisibleChange={this.onVisibleChange}
        disabled={disabled}
      >
        {children}
      </AntPicker>
    )
  }
}
