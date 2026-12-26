export type Engine = 'pdflatex' | 'xelatex' | 'lualatex'

/** `modified` is there for pictures and other files that are not text, to notice when they change. */
export interface FileEntry { path: string; kind: 'file' | 'folder'; modified?: number }
export interface Source { content: string; version: string }

export interface ProjectConfig { mainFile: string; engine: Engine }

export interface ProjectInfo { name: string; modified: number }

export interface Issue {
  level: 'error' | 'warning' | 'layout'
  message: string
  file?: string
  line?: number
  detail?: string
}

export interface CompileResult {
  status: 'ok' | 'errors' | 'failed' | 'stopped'
  issues: Issue[]
  log: string
  seconds: number
  /** Changes whenever there is a new PDF to show; null when there is none. */
  pdfVersion: string | null
}

export interface Snippet { trigger: string; body: string }

export interface Settings {
  appearance: 'system' | 'light' | 'dark'
  scheme: 'pine' | 'ink' | 'solarized'
  fontFamily: string
  fontSize: number
  lineHeight: number
  keymap: 'default' | 'vim' | 'emacs'
  lineNumbers: boolean
  wrap: boolean
  spellcheck: boolean
  closeBrackets: boolean
  autoCompile: boolean
  snippets: Snippet[]
  /** Whether the tour has started once, so that it only starts by itself the first time. */
  tourSeen: boolean
}

export const defaultSettings: Settings = {
  appearance: 'system',
  scheme: 'pine',
  fontFamily: 'JetBrains Mono Variable',
  fontSize: 14,
  lineHeight: 1.6,
  keymap: 'default',
  lineNumbers: true,
  wrap: true,
  spellcheck: true,
  closeBrackets: true,
  autoCompile: true,
  snippets: [
    { trigger: 'fig', body: '\\begin{figure}[htbp]\n  \\centering\n  \\includegraphics[width=0.8\\linewidth]{${file}}\n  \\caption{${caption}}\n  \\label{fig:${label}}\n\\end{figure}' },
    { trigger: 'tab', body: '\\begin{table}[htbp]\n  \\centering\n  \\caption{${caption}}\n  \\label{tab:${label}}\n  \\begin{tabular}{ll}\n    ${cells}\n  \\end{tabular}\n\\end{table}' },
    { trigger: 'eq', body: '\\begin{equation}\n  \\label{eq:${label}}\n  ${formula}\n\\end{equation}' },
  ],
  tourSeen: false,
}

/** Built-in templates have a description, and a picture in public/templates. The user's own have neither. */
export interface Template { name: string; description?: string }

export interface Status {
  tools: Record<'latexmk' | Engine | 'biber' | 'synctex', boolean>
  /** Whether untrusted projects are compiled in a sandbox. */
  sandbox: boolean
  projectsFolder: string
  templates: Template[]
  /** Run once in a terminal, this connects Claude Code to the app. */
  claudeCommand: string
  /** Only when it was installed, not when it runs from a copy of the code. */
  version?: string
}

export interface PdfBox { page: number; x: number; y: number; width: number; height: number }

const textExtensions = /\.(tex|ltx|bib|sty|cls|bst|bbx|cbx|def|cfg|tikz|pgf|txt|md|csv|tsv|dat|json|ya?ml|r|py|m|jl)$/i
export const isTextFile = (path: string) => textExtensions.test(path) || /(^|\/)(latexmkrc|Makefile|LICENSE|README)$/.test(path)
export const isImageFile = (path: string) => /\.(png|jpe?g|gif|svg|webp)$/i.test(path)

export interface OpenedProject {
  files: FileEntry[]
  /** Text files, except those the browser already has in the same version. */
  sources: Record<string, Source>
  unchanged: string[]
  config: ProjectConfig
  pdfVersion: string | null
  /** Whether documents in this project may start other programs while compiling. */
  trusted: boolean
  /** Whether the last PDF shows one chapter of a longer document. */
  chapterOnly: boolean
  /** The command that starts Claude Code here, and the settings and instructions for it that came with the project. */
  claude: { start: string; files: string[] }
}

/** What the user is looking at, for a program that works with them, such as Claude Code. */
export interface OpenView {
  project: string
  path: string
  fromLine: number
  toLine: number
  /** The selected text, empty when nothing is selected. */
  text: string
  /** Set when the selection was too long to pass on whole. */
  cut: boolean
  unsaved: boolean
}

export type ProjectEvent = { type: 'changed' }
  /** TeX has finished a pass. The errors are left out when they are not certain yet. */
  | { type: 'pass'; version: string | null; errors?: Issue[] }
  /** Another program compiled or wants to show a place. */
  | { type: 'compiled'; result: CompileResult } | { type: 'show'; path: string; line: number }
