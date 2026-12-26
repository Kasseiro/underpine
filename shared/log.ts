import type { Issue } from './types.ts'

const tidy = (path: string) => path.replace(/^"|"$/g, '').replace(/^\.\//, '')

/** Turns a TeX log into a list of problems. Expects -file-line-error and unwrapped lines. */
export function parseLog(log: string, root = ''): Issue[] {
  const issues: Issue[] = []
  const stack: (string | null)[] = []
  const local = (p: string | null | undefined) => {
    if (!p) return undefined
    const path = tidy(root && p.startsWith(root + '/') ? p.slice(root.length + 1) : p)
    return path.startsWith('/') ? undefined : path
  }
  const here = () => local(stack.findLast(f => f !== null))
  const lines = log.split(/\r?\n/)

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]

    const located = /^((?:\.{0,2}\/)?[^:()]*\.[a-zA-Z]+):(\d+): (.+)$/.exec(line)
    const bare = located ? null : /^! (.+)$/.exec(line)
    if (located || bare) {
      let message = (located ? located[3] : bare![1]).trim()
      if (/^\s*==> Fatal error/.test(message)) continue
      let lineNo = located ? Number(located[2]) : undefined
      let detail = ''
      for (let j = i + 1; j < Math.min(i + 14, lines.length); j++) {
        const context = /^l\.(\d+) ?(.*)$/.exec(lines[j])
        if (context) {
          lineNo ??= Number(context[1])
          detail = context[2].trim()
          i = j + 1
          break
        }
        if (/^! |^[^:()]*\.[a-zA-Z]+:\d+: /.test(lines[j])) break
      }
      // The offending command is the last thing TeX read before it stopped.
      if (/^Undefined control sequence/.test(message)) {
        const command = /(\\[a-zA-Z@]+|\\.)\s*$/.exec(detail)?.[1]
        if (command) message = `Undefined command ${command}`
      }
      issues.push({ level: 'error', message: message.replace(/^(LaTeX|Package \S+|Class \S+) Error: /, ''), file: located ? local(located[1]) : here(), line: lineNo, detail: detail || undefined })
      continue
    }

    const warning = /^(LaTeX|Package|Class|pdfTeX|LaTeX Font)( [\w.-]+)? [Ww]arning(?: \([^)]*\))?: (.*)$/.exec(line)
    if (warning) {
      let message = warning[3]
      while (i + 1 < lines.length && lines[i + 1].trim() && /^\(\S+\)\s{2,}|^\s{6,}\S/.test(lines[i + 1])) {
        message += ' ' + lines[++i].replace(/^\(\S+\)/, '').trim()
      }
      message = message.replace(/\s+/g, ' ').trim()
      // Shell escape is off on purpose, and packages that need it raise their own error.
      if (warning[1] !== 'LaTeX Font' && message !== 'Shell escape feature is not enabled.') {
        const at = / on input line (\d+)\.?/.exec(message)
        issues.push({ level: 'warning', message: message.replace(/ on input line \d+/, ''), file: here(), line: at ? Number(at[1]) : undefined })
      }
      continue
    }

    const box = /^((?:Over|Under)full \\[hv]box \([^)]*\))(?:.*?(?:at lines|detected at line) (\d+))?/.exec(line)
    if (box) {
      issues.push({ level: 'layout', message: box[1], file: here(), line: box[2] ? Number(box[2]) : undefined })
      // The lines up to the next blank one quote the document, brackets and all.
      while (i + 1 < lines.length && lines[i + 1].trim() && !/^([()]|\[\d)/.test(lines[i + 1])) i++
      continue
    }

    for (const m of line.matchAll(/\(((?:"[^"]+")|(?:[^\s()[\]{}]*\.[a-zA-Z0-9]+))?|\)/g)) {
      if (m[0] === ')') stack.pop()
      else stack.push(m[1] ? m[1].replace(/"/g, '') : null)
    }
  }

  const seen = new Set<string>()
  const errors = issues.filter(x => x.level === 'error').length
  return issues.filter(x => {
    // This only repeats that an earlier error was fatal.
    if (x.message === 'Emergency stop.' && errors > 1) return false
    const id = [x.level, x.message, x.file, x.line].join('|')
    return seen.has(id) ? false : (seen.add(id), true)
  })
}

/** Problems reported by Biber or BibTeX in their .blg file. */
export function parseBibLog(blg: string): Issue[] {
  const issues: Issue[] = []
  for (const line of blg.split(/\r?\n/)) {
    const biber = /(WARN|ERROR) - (.*)$/.exec(line)
    const bibtex = /^Warning--(.*)$/.exec(line)
    if (biber) issues.push({ level: biber[1] === 'ERROR' ? 'error' : 'warning', message: biber[2].trim() })
    else if (bibtex) issues.push({ level: 'warning', message: bibtex[1].trim() })
    else if (/^I couldn't open (database|style) file/.test(line)) issues.push({ level: 'error', message: line.trim() })
  }
  return issues
}
