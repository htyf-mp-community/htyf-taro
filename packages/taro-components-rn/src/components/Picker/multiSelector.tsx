import AntPicker from '@ant-design/react-native/lib/picker'
import * as React from 'react'

import { noop } from '../../utils'
import { options } from './options'
import { MultiSelectorProps, MultiSelectorState } from './PropsType'

/**
 * 比较数组内每个数值
 *
 * @returns true = same, false = different
 */
function shallowDiffValue(value: number[] = [], lastValue: number[] = []): boolean {
  if (value.length !== lastValue.length) return false
  for (let i = 0; i < value.length; i++) {
    if (value[i] !== lastValue[i]) {
      return false
    }
  }
  return true
}

function indexes (range: any[][], values: number[]) {
  return range.map((column, i) => column[values[i]]?.value ?? 0)
}

// Todo: 支持 defaultValue
export default class MultiSelector extends React.Component<MultiSelectorProps, MultiSelectorState> {
  static defaultProps = {
    range: [],
    value: []
  }

  state: MultiSelectorState = {
    cols: 3,
    pRange: [],
    pValue: [],
    range: [],
    value: []
  }

  dismissByOk = false

  static getDerivedStateFromProps(nextProps: MultiSelectorProps, lastState: MultiSelectorState): MultiSelectorState | null {
    let ret: any = null

    if (nextProps.range !== lastState.pRange || nextProps.rangeKey !== lastState.pRangeKey) {
      ret = ret || {}
      nextProps.range && (ret.cols = nextProps.range.length)
      ret.pRange = nextProps.range
      ret.pRangeKey = nextProps.rangeKey
      ret.range = (nextProps.range || []).map(column => options(column, nextProps.rangeKey))
      ret.value = indexes(ret.range, lastState.value)
    }

    if ((ret && nextProps.value?.length) || !shallowDiffValue(nextProps.value, lastState.pValue)) {
      // 初始化的时候和点击确认时候，会走到里面
      ret = ret || {}
      ret.pValue = nextProps.value
      ret.value = indexes(ret.range || lastState.range, nextProps.value)
    }

    return ret
  }

  onChange = (value: any[]): void => {
    const { onChange = noop } = this.props
    const { range } = this.state
    const confirmed = indexes(range, value)
    if (!this.props.value?.length) this.setState({ value: confirmed })
    onChange({ detail: { value: confirmed.slice() } })
  }

  // Ant keeps the draft until OK. Publishing it as value here would also commit it on cancel.
  onPickerChange = (value: any[], column: number): void => {
    const { onColumnChange = noop } = this.props
    onColumnChange({ detail: { column, value: indexes(this.state.range, value)[column] } })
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

  render(): React.ReactNode {
    const { children, disabled, itemStyle, indicatorStyle } = this.props
    const { cols, range, value } = this.state

    return (
      // @ts-ignore
      <AntPicker
        data={range}
        cascade={false}
        value={value}
        cols={cols}
        itemStyle={itemStyle}
        indicatorStyle={indicatorStyle}
        onChange={this.onChange}
        onPickerChange={this.onPickerChange}
        onOk={this.onOk}
        onVisibleChange={this.onVisibleChange}
        disabled={disabled}
      >
        {children}
      </AntPicker>
    )
  }
}
