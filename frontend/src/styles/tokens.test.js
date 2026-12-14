import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import tailwindConfig from '../../tailwind.config.js'

// Showroom semantic tokens (design §1, plan 01). Every text token must read
// at WCAG AA on every surface, in both themes, so the check is mechanical.

// vitest runs with css: false (CSS imports come back empty, even ?raw) and
// jsdom gives import.meta.url a non-file scheme, so read from the frontend root.
const css = readFileSync(resolve(process.cwd(), 'src/styles/tokens.css'), 'utf8')

const THEMES = ['dark', 'light']
const SURFACES = ['--bg-page', '--bg-card', '--bg-raised', '--bg-floor']
const TEXT = ['--ink', '--ink-muted']
const RARITY = ['--rarity-common', '--rarity-uncommon', '--rarity-rare', '--rarity-epic', '--rarity-legendary']

function themeBlock(theme) {
  const m = css.match(new RegExp(`:root\\[data-theme="${theme}"\\]\\s*\\{([^}]*)\\}`))
  if (!m) throw new Error(`no :root[data-theme="${theme}"] block in tokens.css`)
  const vars = {}
  for (const [, name, value] of m[1].matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)) vars[name] = value.trim()
  return vars
}

function luminance(hex) {
  const h = hex.replace('#', '')
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255)
  const lin = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

describe('Showroom tokens', () => {
  for (const theme of THEMES) {
    describe(`${theme} theme`, () => {
      const vars = themeBlock(theme)

      it('defines every semantic token as a hex colour', () => {
        for (const name of [...SURFACES, ...TEXT, '--line', '--accent', ...RARITY]) {
          expect(vars[name], `${name} in ${theme}`).toMatch(/^#[0-9a-f]{6}$/i)
        }
      })

      for (const text of TEXT) {
        for (const surface of SURFACES) {
          it(`${text} on ${surface} reaches 4.5:1`, () => {
            expect(contrast(vars[text], vars[surface])).toBeGreaterThanOrEqual(4.5)
          })
        }
      }

      it('--accent on --bg-card reaches 3:1', () => {
        expect(contrast(vars['--accent'], vars['--bg-card'])).toBeGreaterThanOrEqual(3)
      })
    })
  }

  it('keeps the old :root variables that pages not yet rebuilt use', () => {
    const root = css.match(/(^|\n):root\s*\{([^}]*)\}/)[2]
    expect(root).toMatch(/--surface-page:\s*linear-gradient\(180deg, #09131f 0%, #0d1b2a 40%, #0f1e30 100%\);/)
    expect(root).toMatch(/--surface-card:\s*rgba\(255, 255, 255, 0\.03\);/)
    expect(root).toMatch(/--sc-accent:\s*#22d3ee;/)
  })
})

describe('Tailwind mapping', () => {
  const colors = tailwindConfig.theme.extend.colors

  it.each([
    [['surface', 'page'], '--bg-page'],
    [['surface', 'card'], '--bg-card'],
    [['surface', 'raised'], '--bg-raised'],
    [['surface', 'floor'], '--bg-floor'],
    [['ink', 'DEFAULT'], '--ink'],
    [['ink', 'muted'], '--ink-muted'],
    [['line'], '--line'],
    [['accent'], '--accent'],
    [['rarity', 'legendary'], '--rarity-legendary'],
  ])('%j resolves to var(%s)', (path, token) => {
    const value = path.reduce((o, k) => o?.[k], colors)
    expect(value).toBe(`var(${token})`)
  })

  it('keeps the old sc-* colours', () => {
    expect(colors['sc-accent']).toBe('#22d3ee')
    expect(colors['sc-dark']).toBe('#0d1b2a')
  })
})
