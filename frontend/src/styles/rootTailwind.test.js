import root from '../../../tailwind.config.js'
import frontend from '../../tailwind.config.js'

// CI's root `npm run build` compiles frontend/src/index.css with the repo-root
// Tailwind config. When that config was an old copy without the Showroom
// colours, `@apply ring-accent` failed the build (plan 59, run 52638531536).

describe('root Tailwind config', () => {
  it('uses the frontend theme and plugins', () => {
    expect(root.theme).toBe(frontend.theme)
    expect(root.plugins).toBe(frontend.plugins)
  })

  it('scans the frontend source from the repo root', () => {
    expect(root.content).toContain('./frontend/src/**/*.{js,jsx}')
    expect(root.content).toContain('./frontend/index.html')
  })
})
