import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, it, expect, beforeEach, vi } from 'vitest'

// index.html's inline guard: just after a deploy a page can still name the previous build's
// script, which the new build no longer has. It reloads once per missing file.
const html = readFileSync(resolve(__dirname, '../index.html'), 'utf-8')
const guard = html.match(/<script data-asset-reload>([\s\S]*?)<\/script>/)?.[1]

function failScript(src, type = 'module') {
  const s = document.createElement('script')
  s.type = type
  s.src = src
  document.head.appendChild(s)
  s.dispatchEvent(new Event('error'))
  s.remove()
}

describe('index.html asset reload guard', () => {
  let reload
  let remove
  beforeEach(() => {
    sessionStorage.clear()
    reload = vi.fn()
    const add = window.addEventListener.bind(window)
    const listeners = []
    window.addEventListener = (type, fn, opts) => {
      listeners.push([type, fn, opts])
      add(type, fn, opts)
    }
    new Function('location', guard)({ reload })
    window.addEventListener = add
    remove = () => listeners.forEach(([t, fn, o]) => window.removeEventListener(t, fn, o))
    return () => remove()
  })

  it('is in index.html before the app script', () => {
    expect(guard).toBeTruthy()
    expect(html.indexOf('data-asset-reload')).toBeLessThan(html.indexOf('type="module"'))
  })

  it('reloads once when a build script fails to load', () => {
    failScript('https://scbridge.app/assets/index-Old.js')
    expect(reload).toHaveBeenCalledTimes(1)
    failScript('https://scbridge.app/assets/index-Old.js')
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('tries again for a different missing file', () => {
    failScript('https://scbridge.app/assets/index-Old.js')
    failScript('https://scbridge.app/assets/index-Older.js')
    expect(reload).toHaveBeenCalledTimes(2)
  })

  it('ignores scripts that are not build files', () => {
    failScript('https://www.googletagmanager.com/gtag/js', 'text/javascript')
    failScript('https://example.com/other.js')
    expect(reload).not.toHaveBeenCalled()
  })
})
