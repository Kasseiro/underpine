import { snippetCompletion, type Completion, type CompletionContext, type CompletionResult } from '@codemirror/autocomplete'
import { plain, shortAuthors, yearOf } from '../shared/bibtex.ts'
import { isImageFile } from '../shared/types.ts'
import { settings, type ProjectStore } from './store.ts'

const commands = `section{} subsection{} subsubsection{} chapter{} part{} paragraph{} textbf{} textit{} emph{} texttt{} textsc{} underline{}
footnote{} caption{} label{} ref{} eqref{} autoref{} cref{} pageref{} cite{} textcite{} parencite{} autocite{} footcite{} citet{} citep{} nocite{}
includegraphics{} input{} include{} usepackage{} documentclass{} addbibresource{} printbibliography bibliography{} bibliographystyle{} title{} author{} date{}
maketitle tableofcontents listoffigures listoftables today item centering linewidth textwidth newpage clearpage noindent newcommand{}{} renewcommand{}{}
url{} href{}{} frac{}{} sqrt{} sum int prod lim infty partial nabla cdot cdots ldots times leq geq neq approx equiv sim in notin subset subseteq cup cap
forall exists rightarrow Rightarrow leftarrow Leftrightarrow mapsto to left right mathbb{} mathcal{} mathbf{} mathrm{} text{} operatorname{} hat{} bar{} tilde{} vec{} overline{}
alpha beta gamma delta epsilon varepsilon zeta eta theta iota kappa lambda mu nu xi pi rho sigma tau upsilon phi varphi chi psi omega
Gamma Delta Theta Lambda Xi Pi Sigma Phi Psi Omega toprule midrule bottomrule hline multicolumn{}{}{} multirow{}{}{} appendix enquote{} frametitle{} pause`.split(/\s+/)

const commandOptions: Completion[] = [
  snippetCompletion('\\begin{${name}}\n\t${}\n\\end{${name}}', { label: '\\begin', type: 'keyword', detail: 'environment', boost: 5 }),
  ...commands.map(c => {
    const name = '\\' + c.replace(/\{\}/g, '')
    let n = 0
    return c.includes('{}')
      ? snippetCompletion('\\' + c.replace(/\{\}/g, () => `{\${${++n}:}}`), { label: name, type: 'keyword' })
      : { label: name, type: 'keyword' }
  }),
]

const environments = `document abstract figure table tabular itemize enumerate description equation equation* align align* gather multline cases matrix pmatrix bmatrix
center quote quotation verbatim minipage theorem lemma proof definition frame block columns tikzpicture subfigure lstlisting`.split(/\s+/)
const packages = `amsmath amssymb amsthm babel biblatex booktabs caption cleveref csquotes enumitem fancyhdr fontenc fontspec geometry graphicx hyperref inputenc
listings longtable mathtools microtype minted multirow natblib parskip pgfplots setspace siunitx subcaption tabularx tikz titlesec todonotes unicode-math xcolor`.replace('natblib', 'natbib').split(/\s+/)

/** Text of the argument being typed when the cursor is inside `\command[..]{...|`. */
const argument = /\\([a-zA-Z]+)\*?\s*(?:\[[^\]]*\]\s*)*\{([^{}]*)$/

export function latexCompletions(project: () => ProjectStore) {
  return (context: CompletionContext): CompletionResult | null => {
    const line = context.state.doc.lineAt(context.pos)
    const before = line.text.slice(0, context.pos - line.from)
    if (/(^|[^\\])%/.test(before)) return null
    const store = project()

    const arg = argument.exec(before)
    if (arg) {
      const [, command, value] = arg
      const typed = value.slice(value.lastIndexOf(',') + 1).trimStart()
      const from = context.pos - typed.length
      const pick = (options: Completion[]) => ({ from, options, validFor: /^[^,{}]*$/ })

      if (/cite/i.test(command)) {
        const words = plain(typed).toLowerCase().split(/\s+/).filter(Boolean)
        const { entries, uses } = store.library
        const options = entries
          .map(e => ({ e, text: `${e.key} ${plain(`${e.fields.author ?? ''} ${e.fields.editor ?? ''} ${e.fields.title ?? ''}`)} ${yearOf(e)}`.toLowerCase() }))
          .filter(({ text }) => words.every(w => text.includes(w)))
          .sort((a, b) => Number(b.e.key.toLowerCase().startsWith(typed.toLowerCase())) - Number(a.e.key.toLowerCase().startsWith(typed.toLowerCase())) || (uses.get(b.e.key) ?? 0) - (uses.get(a.e.key) ?? 0))
          .slice(0, 80)
          .map(({ e }) => ({ label: e.key, type: 'reference', detail: [shortAuthors(e), yearOf(e)].filter(Boolean).join(' '), info: plain(e.fields.title ?? '') || undefined }))
        // Matching on author and title is done above, so the editor must not filter by key again.
        return { from, options, filter: false }
      }
      if (/^([a-zA-Z]*ref|labelcref)$/.test(command)) return pick(store.library.index.labels.map(l => ({ label: l.name, type: 'label', detail: l.path })))
      if (command === 'begin' || command === 'end') return pick(environments.map(label => ({ label, type: 'type' })))
      if (/^(usepackage|RequirePackage)$/.test(command)) return pick(packages.map(label => ({ label, type: 'type' })))
      const files = store.files.filter(f => f.kind === 'file').map(f => f.path)
      const paths = (list: string[]) => pick(list.map(label => ({ label, type: 'file' })))
      if (command === 'includegraphics') return paths(files.filter(f => isImageFile(f) || /\.(pdf|eps)$/i.test(f)))
      if (/^(input|include|subfile)$/.test(command)) return paths(files.filter(f => /\.tex$/i.test(f) && f !== store.current).map(f => f.replace(/\.tex$/i, '')))
      if (command === 'addbibresource') return paths(files.filter(f => /\.bib$/i.test(f)))
      if (command === 'bibliography') return paths(files.filter(f => /\.bib$/i.test(f)).map(f => f.replace(/\.bib$/i, '')))
    }

    const command = /\\[a-zA-Z]*$/.exec(before)
    if (command) return { from: context.pos - command[0].length, options: commandOptions, validFor: /^\\[a-zA-Z]*$/ }

    const word = /(?:^|\s)([a-zA-Z][\w-]*)$/.exec(before)
    if (word) {
      const options = settings.value.snippets.filter(s => s.trigger && s.trigger.startsWith(word[1])).map(s => snippetCompletion(s.body, { label: s.trigger, type: 'snippet', detail: 'snippet' }))
      if (options.length) return { from: context.pos - word[1].length, options }
    }
    return null
  }
}
