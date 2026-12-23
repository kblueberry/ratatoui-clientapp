import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import App from './App.tsx'

describe('App', () => {
  it('renders the base application shell without errors', () => {
    expect(() => renderToString(<App />)).not.toThrow()
    expect(renderToString(<App />)).toBe('')
  })

  it('mounts and unmounts cleanly in a DOM container', async () => {
    const previousActEnvironment = (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT
    ;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)

    try {
      await act(async () => {
        root.render(<App />)
      })
      expect(container.childElementCount).toBe(0)
      expect(container.textContent).toBe('')
    } finally {
      await act(async () => {
        root.unmount()
      })
      container.remove()
      ;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = previousActEnvironment
    }
  })
})
