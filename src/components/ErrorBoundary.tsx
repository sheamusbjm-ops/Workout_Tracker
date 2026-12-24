import { Component, type ReactNode } from 'react'
import { ActionButton } from './kit'

/** Without this, one error anywhere empties the whole screen. Give it a key to start over when the page changes. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <main role="alert" className="mx-auto flex min-h-[80vh] max-w-xl flex-col justify-center bg-ink px-6 text-soft">
        <h1 className="font-title text-3xl">This page didn’t load</h1>
        <p className="mt-2 text-dim">Something went wrong while opening it. Reloading doesn’t change anything you’ve saved.</p>
        <ActionButton className="mt-6" onClick={() => window.location.reload()}>Reload SHEA</ActionButton>
      </main>
    )
  }
}
