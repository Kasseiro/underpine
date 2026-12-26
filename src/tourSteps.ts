export type Place = 'home' | 'project'
export interface Stage { panel?: 'files' | 'search' | 'references' | 'guide'; problems?: boolean }
export interface Step {
  id: string
  /** The screen it belongs to; without one it fits on both. */
  place?: Place
  title: string
  /** Words between backticks are shown as code. */
  text: (canCompile: boolean) => string
  /** What to point at. When several elements match, the box covers them all. */
  target?: string
  stage?: Stage
  keys?: [string, string][]
}

export const exampleProject = 'Underpine example'

export const steps: Step[] = [
  {
    id: 'welcome', title: 'Welcome to Underpine',
    text: () => 'This shows you what is where, in about two minutes. Go through it with the arrow keys or the buttons. Escape leaves it at any time.',
  },
  {
    id: 'projects', place: 'home', title: 'Your projects are folders', target: '.home main > section',
    text: () => 'Nothing is hidden in a database. To bring in existing work, copy its folder into the one named here and reload this page.',
  },
  {
    id: 'create', place: 'home', title: 'Start from a template', target: '.home form',
    text: () => 'A template is a complete document that already compiles, so you replace text instead of facing a blank page. Everything in it can be changed later.',
  },
  {
    id: 'example', place: 'home', title: 'Look inside a project',
    text: () => `The rest of the tour needs an open project. This makes one called “${exampleProject}” from the Article template, or opens it if you already have it. Your other projects are left alone.`,
  },
  {
    id: 'files', place: 'project', title: 'Files and outline', target: '.body > nav, aside', stage: { panel: 'files' },
    text: () => 'The file marked “main” is the one that becomes the PDF. The outline below it follows your sections into other files, so click a heading to go there. The buttons at the edge switch panels.',
  },
  {
    id: 'write', place: 'project', title: 'Let the editor do the typing', target: '.source',
    text: () => 'Type `\\` for commands, `\\ref{` for your labels, and `\\cite{` to find a source by author or title. Type `fig` and press Tab for a whole figure. Prefer to see less code? Switch to Visual above the text.',
  },
  {
    id: 'compile', place: 'project', title: 'Saved and compiled as you write', target: '.preview > .bar, .preview > .problems', stage: { problems: true },
    text: canCompile => canCompile
      ? 'There is no save button, and the PDF follows when you pause. Turn off Live to compile only on Ctrl+S. Click an error to go to its line. Long documents split with `\\include` also get “This chapter only”.'
      : 'There is no save button. Making the PDF needs TeX Live, which is not installed yet: the box at the top says how to get it. After that, errors are listed here, and a click takes you to the line.',
  },
  {
    id: 'pdf', place: 'project', title: 'From the PDF to the source, and back', target: '.preview',
    text: () => 'Spotted a typo in the PDF? Double-click it, and the editor goes to that line. Ctrl+Alt+J does the opposite, and shows the line you are writing in the PDF.',
  },
  {
    id: 'search', place: 'project', title: 'Search the whole project', target: '.body > nav, aside', stage: { panel: 'search' },
    text: () => 'This looks through every file at once. Use it to change a term everywhere: Replace all has an Undo.',
  },
  {
    id: 'references', place: 'project', title: 'References without typing them', target: '.body > nav, aside', stage: { panel: 'references' },
    text: () => 'Press Add and paste a DOI, arXiv ID or ISBN, and the details are filled in. Before you hand in, look at Missing, Unused and Duplicates. A red dot on the button means something needs attention.',
  },
  {
    id: 'guide', place: 'project', title: 'When you forget a command', target: '.body > nav, aside', stage: { panel: 'guide' },
    text: () => 'Search the LaTeX guide for what you want, such as “bold” or “not equal”. It explains commands, symbols, packages and errors, and can insert an example at the cursor.',
  },
  {
    id: 'claude', place: 'project', title: 'Write together with Claude', target: '.top .claude',
    text: () => 'Have a Claude plan? Connect Claude Code here, once. It can then edit your document while you watch, fix errors and add references. It is optional, and nothing is shared until you connect it.',
  },
  {
    id: 'layout', place: 'project', title: 'Make room', target: '[aria-label="Source only"], [aria-label="Source and PDF"], [aria-label="PDF only"]',
    text: () => 'Show only the source while drafting, or only the PDF while proofreading. In a wide window you can also drag the gap between them.',
  },
  {
    id: 'settings', place: 'project', title: 'Set it up your way', target: '.top [aria-label="Settings"]',
    text: () => 'Theme, fonts, Vim or Emacs keys, and your own snippets are here. So is the compiler: choose XeLaTeX or LuaLaTeX if your document needs its own fonts.',
  },
  {
    id: 'finish', place: 'project', title: 'Worth remembering',
    text: () => 'Hold the pointer over any button to see its name. To see this again, open Settings and look under Help.',
    keys: [['Ctrl+Enter', 'Compile now'], ['Ctrl+Alt+J', 'Show this line in the PDF'], ['Ctrl+Shift+F', 'Search the project'], ['Ctrl+B, Ctrl+I', 'Bold, italic'], ['Ctrl+Space', 'Suggest something']],
  },
]

export interface Position { id: string; from: Place }

/** The steps of a tour that began on `from`. */
export const route = (from: Place) => steps.filter(s => from === 'home' || s.place !== 'home')

/** Where the tour goes on when a screen appears, by its own doing or through the browser's Back button. */
export function arriveAt(at: Position, screen: Place): Position {
  const { place } = steps.find(s => s.id === at.id)!
  if (screen === 'home' && place === 'project') return { id: 'example', from: 'home' }
  if (screen === 'project' && at.from === 'home' && place !== 'project') return { id: 'files', from: 'home' }
  return at
}

export function readPosition(text: string | null): Position | null {
  try {
    const { id, from } = JSON.parse(text ?? '')
    return steps.some(s => s.id === id) && (from === 'home' || from === 'project') ? { id, from } : null
  } catch { return null }
}

export interface Size { width: number; height: number }
export interface Box { left: number; top: number; right: number; bottom: number }
const margin = 12
const pad = 4

/** Puts the card beside its target. Where there is no room, less of the target is lit instead of covering it. */
export function arrange(target: Box | null, card: Size, screen: Size): { hole: Box | null; left: number; top: number } {
  const clamp = (v: number, max: number) => Math.max(margin, Math.min(v, max - margin))
  const middle = { hole: null, left: clamp((screen.width - card.width) / 2, screen.width), top: clamp((screen.height - card.height) / 2, screen.height) }
  if (!target) return middle
  const hole = { left: Math.max(pad, target.left - pad), top: Math.max(pad, target.top - pad), right: Math.min(screen.width - pad, target.right + pad), bottom: Math.min(screen.height - pad, target.bottom + pad) }
  if (hole.right <= hole.left || hole.bottom <= hole.top) return middle

  const left = clamp(hole.left, screen.width - card.width)
  const top = clamp(hole.top, screen.height - card.height)
  const beside = [{ left: hole.right + margin, top }, { left: hole.left - margin - card.width, top }]
  const stacked = [{ left, top: hole.bottom + margin }, { left, top: hole.top - margin - card.height }]
  const wide = hole.right - hole.left > hole.bottom - hole.top
  const fits = (p: { left: number; top: number }) => p.left >= margin && p.top >= margin && p.left + card.width <= screen.width - margin && p.top + card.height <= screen.height - margin
  const place = (wide ? [...stacked, ...beside] : [...beside, ...stacked]).find(fits)
  if (place) return { hole, ...place }

  const low = screen.height - margin - card.height
  const above = { ...hole, bottom: Math.min(hole.bottom, low - margin) }
  const below = { ...hole, top: Math.max(hole.top, margin * 2 + card.height) }
  const enough = 24
  if (above.bottom - above.top >= Math.max(enough, below.bottom - below.top)) return { hole: above, left, top: low }
  return below.bottom - below.top >= enough ? { hole: below, left, top: margin } : middle
}
