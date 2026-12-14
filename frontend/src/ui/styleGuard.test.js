import { findStyleViolations, checkRebuiltFiles } from './styleGuard'

// Unit tests for the style guard itself (UX overhaul plan 03).
// rebuiltFiles.test.js runs the guard over the real list of rebuilt files.

const rules = (src) => findStyleViolations(src).map((v) => v.rule)

describe('findStyleViolations', () => {
  it.each([
    ['text-gray-400', 'grey-class'],
    ['hover:bg-slate-800/50', 'grey-class'],
    ['border-zinc-700', 'grey-class'],
    ['divide-neutral-600', 'grey-class'],
    ['ring-stone-300', 'grey-class'],
  ])('flags the Tailwind grey %s', (cls) => {
    expect(rules(`<div className="p-2 ${cls}" />`)).toEqual(['grey-class'])
  })

  it.each(['#fff', '#1f4fff', '#12151a80'])('flags the hex colour %s', (hex) => {
    expect(rules(`const c = '${hex}'`)).toEqual(['hex-colour'])
  })

  it('flags a hex colour inside an arbitrary Tailwind value', () => {
    expect(rules('<p className="text-[#a2a8b3]" />')).toEqual(['hex-colour'])
  })

  it.each(['text-[11px]', 'text-[0.7rem]', 'md:text-[13px]'])('flags the hand-picked size %s', (cls) => {
    expect(rules(`<p className="${cls}" />`)).toEqual(['pixel-text'])
  })

  it('flags uppercase as a class and as a style value', () => {
    expect(rules('<p className="uppercase" />')).toEqual(['uppercase'])
    expect(rules("const s = { textTransform: 'uppercase' }")).toEqual(['uppercase'])
  })

  it('flags font-mono unless the same element is marked as a code', () => {
    expect(rules('<span className="font-mono">x</span>')).toEqual(['font-mono'])
    expect(rules('<span data-code className="font-mono">{uuid}</span>')).toEqual([])
  })

  it('passes token utilities and the type scale', () => {
    expect(rules('<div className="bg-surface-card text-ink-muted border-line text-sm font-wide text-accent" />')).toEqual([])
  })

  it('does not flag a link anchor or words that only look like colours', () => {
    expect(rules('<a href="#top">Top</a>')).toEqual([])
    expect(rules('<Gray400Icon />')).toEqual([])
  })

  it('reports the line number and the matched text', () => {
    const [v] = findStyleViolations('ok\n<div className="text-gray-500" />')
    expect(v).toMatchObject({ line: 2, rule: 'grey-class', match: 'text-gray-500' })
  })
})

describe('checkRebuiltFiles', () => {
  const files = { 'src/ui/Good.jsx': '<b className="text-ink" />', 'src/ui/Bad.jsx': '\n<b className="uppercase" />' }
  const read = (p) => {
    if (!(p in files)) throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' })
    return files[p]
  }

  it('passes an empty list', () => {
    expect(checkRebuiltFiles([], read)).toEqual([])
  })

  it('names the file, line and rule for each violation', () => {
    expect(checkRebuiltFiles(['src/ui/Good.jsx', 'src/ui/Bad.jsx'], read)).toEqual([
      'src/ui/Bad.jsx:2 uppercase "uppercase"',
    ])
  })

  it('fails when a listed file does not exist', () => {
    expect(checkRebuiltFiles(['src/ui/Gone.jsx'], read)).toEqual(['src/ui/Gone.jsx: listed but does not exist'])
  })
})
