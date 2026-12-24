import * as React from 'react'
import { QueryContext } from '../../query'

// Keep labels local to the page, including when two copies of a route are open.
export abstract class LabelTarget<P extends { id?: string }, S> extends React.Component<P, S> {
  static contextType = QueryContext
  private releaseLabel?: () => void
  private registeredScope?: React.ContextType<typeof QueryContext>
  abstract _simulateNativePress(): void

  private bindLabel () {
    this.releaseLabel?.()
    const scope = this.registeredScope = this.context as React.ContextType<typeof QueryContext>
    const { id } = this.props
    this.releaseLabel = id ? scope?.registerLabelTarget?.(id, () => this._simulateNativePress()) : undefined
  }

  componentDidMount () { this.bindLabel() }
  componentDidUpdate (previous: P) {
    if (this.props.id !== previous.id || this.registeredScope !== this.context) this.bindLabel()
  }
  componentWillUnmount () { this.releaseLabel?.() }
}
