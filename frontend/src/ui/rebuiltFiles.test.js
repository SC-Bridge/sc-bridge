import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { checkRebuiltFiles } from './styleGuard'

// Runs the style guard over every source file under src (UX overhaul plan 59,
// design §9). Every page is rebuilt, so there is no list to keep any more: a
// new file is checked the moment it exists. Tests and the test setup are left
// out, since their fixtures hold the colours and classes they check for.

const root = process.cwd()
const SOURCE = /\.(jsx?|tsx?|css)$/
const SKIP = /\.test\.|^src\/test\//

// Files that must hold a raw colour, each with its reason. Only the hex rule
// is lifted for them; every other rule still applies.
const RAW_COLOUR = {
  'src/styles/tokens.css': 'defines the theme colours',
  'src/hooks/useTheme.js': "sets the phone browser bar, which takes a colour, not a variable",
  'src/lib/model/studio.js': 'the 3D studio backdrop, handed to three.js',
  'src/lib/accounts.js': "the swatches a player picks for an RSI account, stored as colours",
}
// The guard names the patterns it bans.
const SELF = 'src/ui/styleGuard.js'

function sourceFiles(dir) {
  const out = []
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) out.push(...sourceFiles(full))
    else if (SOURCE.test(name)) out.push(relative(root, full).replace(/\\/g, '/'))
  }
  return out
}

const files = sourceFiles(resolve(root, 'src')).filter((f) => !SKIP.test(f) && f !== SELF)
const read = (p) => readFileSync(resolve(root, p), 'utf8')

describe('every source file uses Showroom tokens only', () => {
  it('scans the whole of src', () => {
    expect(files).toContain('src/App.jsx')
    expect(files).toContain('src/index.css')
    expect(files.length).toBeGreaterThan(300)
  })

  it('finds no forbidden style in any file', () => {
    const problems = checkRebuiltFiles(files, read).filter((p) => {
      const [file] = p.split(':')
      return !(RAW_COLOUR[file] && / hex-colour "/.test(p))
    })
    expect(problems, problems.join('\n')).toEqual([])
  })

  it('names only files that exist and still hold a raw colour', () => {
    for (const file of Object.keys(RAW_COLOUR)) {
      expect(files, file).toContain(file)
      expect(checkRebuiltFiles([file], read).some((p) => / hex-colour "/.test(p)), file).toBe(true)
    }
  })
})
