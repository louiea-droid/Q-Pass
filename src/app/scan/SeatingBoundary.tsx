'use client'

import { Component, type ReactNode } from 'react'

/** Keeps a render error in the seating view from taking the scanner page down. (Error boundaries must be classes.) */
export default class SeatingBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <form method="dialog" role="alert" className="flex flex-col items-start gap-3">
        <p className="text-bad-text">{'Can\'t show the map. Close and try again.'}</p>
        <button className="h-10 rounded-xl border border-line-strong px-4 text-sm font-bold hover:bg-soft">Close</button>
      </form>
    )
  }
}
