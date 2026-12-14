import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import tailwindConfig from '../../tailwind.config.js'
import { FONT_PRESETS } from '../hooks/useFontPreference'

// Showroom type (design §1, plan 02): Archivo by default, no text step below
// 14 px, and the legibility fonts still win when a player picks one.

const read = (p) => readFileSync(resolve(process.cwd(), p), 'utf8')
const indexCss = read('src/index.css')
const indexHtml = read('index.html')

describe('Showroom type scale', () => {
  const sizes = tailwindConfig.theme.extend.fontSize

  it.each([
    ['xs', '14px'],
    ['sm', '14px'],
    ['base', '16px'],
    ['lg', '19px'],
    ['xl', '24px'],
    ['2xl', '32px'],
    ['3xl', '46px'],
    ['4xl', '64px'],
  ])('text-%s is %s', (key, px) => {
    const value = Array.isArray(sizes[key]) ? sizes[key][0] : sizes[key]
    expect(value).toBe(px)
  })

  it('has no step below 14 px', () => {
    for (const [key, v] of Object.entries(sizes)) {
      const px = parseFloat(Array.isArray(v) ? v[0] : v)
      expect(px, `text-${key}`).toBeGreaterThanOrEqual(14)
    }
  })

  it('offers a font-wide utility at 125% stretch', () => {
    expect(indexCss).toMatch(/\.font-wide\s*\{\s*font-stretch:\s*125%;?\s*\}/)
  })
})

describe('Archivo as the default font', () => {
  it('loads Archivo with its width and weight axes and font-display swap', () => {
    expect(indexHtml).toMatch(/family=Archivo:wdth,wght@62\.\.125,100\.\.900/)
    expect(indexHtml).toMatch(/display=swap/)
  })

  it('sets Archivo as the initial body and display font', () => {
    expect(indexCss).toMatch(/--font-body:\s*"Archivo"/)
    expect(indexCss).toMatch(/--font-display:\s*"Archivo"/)
  })

  it('makes the default preset Archivo', () => {
    expect(FONT_PRESETS.default.body).toMatch(/^"Archivo"/)
    expect(FONT_PRESETS.default.display).toMatch(/^"Archivo"/)
  })

  it.each([
    ['lexend', 'Lexend'],
    ['atkinson', 'Atkinson Hyperlegible'],
    ['opendyslexic', 'OpenDyslexic'],
  ])('keeps the %s preference on %s for body and display', (key, family) => {
    expect(FONT_PRESETS[key].body).toContain(family)
    expect(FONT_PRESETS[key].display).toContain(family)
  })
})
