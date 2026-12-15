import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { checkRebuiltFiles } from './styleGuard'

// Runs the style guard over every file listed in rebuilt-files.json.
// Each page plan adds its files to that list (UX overhaul plan 03, design §9).
// Paths are relative to the frontend root, e.g. "src/ui/Button.jsx".

const root = process.cwd()
const files = JSON.parse(readFileSync(resolve(root, 'src/ui/rebuilt-files.json'), 'utf8'))
const read = (p) => readFileSync(resolve(root, p), 'utf8')

describe('rebuilt files use Showroom tokens only', () => {
  it('lists files as an array of paths', () => {
    expect(Array.isArray(files)).toBe(true)
    for (const f of files) expect(typeof f).toBe('string')
  })

  it('finds no forbidden style in any listed file', () => {
    const problems = checkRebuiltFiles(files, read)
    expect(problems, problems.join('\n')).toEqual([])
  })
})
