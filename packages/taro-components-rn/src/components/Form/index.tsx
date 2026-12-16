import * as React from 'react'
import { View } from 'react-native'

import { FormProps, FormValues } from './PropsType'

const fields = new Set(['_Input', '_Textarea', '_CheckboxGroup', '_RadioGroup', '_Switch', '_Slider', '_Picker'])

class _Form extends React.Component<FormProps, { revision: number }> {
  static displayName = '_Form'
  state = { revision: 0 }
  private values: FormValues = Object.create(null)

  private bindField (child: React.ReactElement<any>, type: string) {
    const props = child.props
    const name: string = props.name
    const text = type === '_Input' || type === '_Textarea'
    const initial = type === '_Switch' ? props.checked : props.value
    if (initial !== undefined) this.values[name] = initial
    else if (!(name in this.values)) {
      this.values[name] = props.defaultValue ?? (text ? '' : type === '_Switch' ? false
        : type === '_CheckboxGroup' ? [] : type === '_RadioGroup' ? '' : 0)
    }
    const update = (handler?: (event: any) => unknown) => (event: any) => {
      this.values[name] = event.detail.value
      const result = handler?.(event)
      if (text && typeof result === 'string') this.values[name] = result
      return result
    }
    const bindings = text
      ? { onInput: update(props.onInput ?? props.onChange), onBlur: update(props.onBlur) }
      : { onChange: update(props.onChange) }
    // Remount only the field on reset so uncontrolled native inputs lose edited text.
    return React.cloneElement(child, {
      key: JSON.stringify([child.key, name, this.state.revision]),
      ...bindings,
      ...((type === '_CheckboxGroup' || type === '_RadioGroup') && {
        _onGroupDataInitial: (value: unknown) => { this.values[name] = value }
      })
    })
  }

  private bind (children: React.ReactNode, names: Set<string>): React.ReactNode {
    return React.Children.map(children, (child: any) => {
      const type = child?.type?.displayName
      if (!child?.type || type === '_Form') return child
      const { formType, onClick, name } = child.props
      if (type === '_Button' && (formType === 'submit' || formType === 'reset')) {
        return React.cloneElement(child, {
          onClick: (event: unknown) => {
            if (formType === 'reset') {
              this.values = Object.create(null)
              this.setState(({ revision }) => ({ revision: revision + 1 }))
              this.props.onReset?.()
            } else {
              this.props.onSubmit?.({ detail: { value: { ...this.values } } })
            }
            onClick?.(event)
          }
        })
      }
      if (fields.has(type) && name) {
        names.add(name)
        return this.bindField(child, type)
      }
      if (!child.props.children || typeof child.props.children === 'function') return child
      return React.cloneElement(child, {}, this.bind(child.props.children, names))
    })
  }

  render () {
    const names = new Set<string>()
    const children = this.bind(this.props.children, names)
    for (const name of Object.keys(this.values)) if (!names.has(name)) delete this.values[name]
    return <View style={this.props.style}>{children}</View>
  }
}

export default _Form
