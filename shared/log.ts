import type { Issue } from './types.ts'

const tidy = (path: string) => path.replace(/^"|"$/g, '').replace(/^\.\//, '')

/**
 * Turns a TeX log into a list of problems. Expects -file-line-error and unwrapped lines.
 * `files` are the project's own files; TeX does not mark where a name with spaces or brackets ends.
 */
export function parseLog(log: string, root = '', files: string[] = []): Issue[] {
  const unusual = files.filter(f => /[\s()]/.test(f)).sort((a, b) => b.length - a.length)
  // Each is compared with much of the log, which takes too long when there are very many.
  const odd = unusual.length > 100 ? [] : unusual
  const known = (text: string) => { for (const f of odd) for (const start of ['./', '']) if (text.startsWith(start + f)) return start + f }
  const issues: Issue[] = []
  const stack: (string | null)[] = []
  const local = (p: string | null | undefined) => {
    if (!p) return undefined
    const path = tidy(root && p.startsWith(root + '/') ? p.slice(root.length + 1) : p)
    return /^(\/|[a-z]:)/i.test(path) ? undefined : path
  }
  const here = () => local(stack.findLast(f => f !== null))
  const lines = log.split(/\r?\n/)

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const oddName = odd.length ? known(line) : undefined

    const located = oddName && /^:\d+: /.test(line.slice(oddName.length))
      ? [line, oddName, ...line.slice(oddName.length + 1).split(/: (.*)/s)]
      : /^((?:[a-zA-Z]:)?[^:()]*\.[a-zA-Z]+):(\d+): (.+)$/.exec(line)
    const bare = located ? null : /^! (.+)$/.exec(line)
    if (located || bare) {
      let message = (located ? located[3] : bare![1]).trim()
      if (/^\s*==> Fatal error/.test(message)) continue
      let lineNo = located ? Number(located[2]) : undefined
      let detail = ''
      const context = lines[i + 1] ?? ''
      for (let j = i + 1; j < Math.min(i + 14, lines.length); j++) {
        const source = /^l\.(\d+) ?(.*)$/.exec(lines[j])
        if (source) {
          lineNo ??= Number(source[1])
          detail = source[2].trim()
          i = j + 1
          break
        }
        if (/^! |^(?:[a-zA-Z]:)?[^:()]*\.[a-zA-Z]+:\d+: /.test(lines[j])) break
      }
      // The line after the error ends with the command, even when it hides inside a macro.
      if (/^Undefined control sequence/.test(message)) {
        const command = /(\\[a-zA-Z@]+|\\.)\s*$/.exec(context)?.[1]
        if (command) message = `Undefined command ${command}`
      }
      issues.push({ level: 'error', message: message.replace(/^(LaTeX|Package \S+|Class \S+) Error: /, ''), file: located ? local(located[1]) : here(), line: lineNo, detail: detail || undefined })
      continue
    }

    // All that \include says about a chapter that is not there.
    const absent = /^No file (.+\.tex)\.$/.exec(line)
    if (absent) { issues.push({ level: 'warning', message: `The file ${tidy(absent[1])} was not found.`, file: here() }); continue }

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

    const brackets = /\(((?:"[^"]+")|(?:[^\s()[\]{}]*\.[a-zA-Z0-9]+))?|\)/g
    for (let m; (m = brackets.exec(line)); ) {
      const name = m[0] === ')' ? undefined : known(line.slice(m.index + 1))
      if (m[0] === ')') stack.pop()
      else if (name) { stack.push(name); brackets.lastIndex = m.index + 1 + name.length }
      else if (stack.length < 5000) stack.push(m[1] ? m[1].replace(/"/g, '') : null)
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
    const syntax = /^(.+?)---line (\d+) of file (.+)$/.exec(line)
    if (syntax) issues.push({ level: 'error', message: syntax[1].trim() + '.', file: tidy(syntax[3].trim()), line: Number(syntax[2]) })
    else if (biber) {
      // Biber names a temporary copy of the file, which means nothing to the reader.
      const message = biber[2].trim().replace(/^BibTeX subsystem: .*?, line (\d+), /, 'Bibliography, line $1: ')
      if (!/^(ERRORS|WARNINGS): \d+$/.test(message)) issues.push({ level: biber[1] === 'ERROR' ? 'error' : 'warning', message })
    }
    else if (bibtex) issues.push({ level: 'warning', message: bibtex[1].trim() })
    else if (/^I couldn't open (database|style) file/.test(line)) issues.push({ level: 'error', message: line.trim() })
  }
  return issues
}
