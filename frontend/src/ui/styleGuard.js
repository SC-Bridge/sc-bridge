// Style guard (UX overhaul plan 03, design §9).
// Rebuilt files may style only with the Showroom tokens and type scale.
// This finds the patterns that would drag a rebuilt page back to the old look.
// The list of rebuilt files is rebuilt-files.json; rebuiltFiles.test.js runs
// the guard over it.

const RULES = [
  // Tailwind greys: text-gray-400, hover:bg-slate-800/50, border-zinc-700 …
  { rule: 'grey-class', re: /\b[a-z]+(?:-[a-z]+)*-(?:gray|slate|zinc|neutral|stone)-\d{2,3}\b/g },
  // Raw hex colours, including inside arbitrary values such as text-[#fff].
  { rule: 'hex-colour', re: /(?<![\w&])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b/g },
  // Hand-picked text sizes: text-[11px], text-[0.7rem].
  { rule: 'pixel-text', re: /\btext-\[[\d.]+(?:px|rem|em)\]/g },
  // Capitals as decoration, as a class or a style value.
  { rule: 'uppercase', re: /\buppercase\b/g },
  // Monospace only for codes: allowed on an element that carries data-code.
  { rule: 'font-mono', re: /\bfont-mono\b/g, allowIf: /\bdata-code\b/ },
]

export function findStyleViolations(source) {
  const out = []
  source.split(/\r?\n/).forEach((text, i) => {
    for (const { rule, re, allowIf } of RULES) {
      if (allowIf && allowIf.test(text)) continue
      for (const m of text.matchAll(re)) out.push({ line: i + 1, rule, match: m[0] })
    }
  })
  return out
}

// files: paths relative to the frontend root. read(path) returns the source,
// or throws with code ENOENT when the file is missing.
export function checkRebuiltFiles(files, read) {
  const problems = []
  for (const file of files) {
    let source
    try {
      source = read(file)
    } catch (err) {
      if (err.code === 'ENOENT') {
        problems.push(`${file}: listed but does not exist`)
        continue
      }
      throw err
    }
    for (const v of findStyleViolations(source)) problems.push(`${file}:${v.line} ${v.rule} "${v.match}"`)
  }
  return problems
}
