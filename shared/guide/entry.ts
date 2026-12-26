/**
 * One page of the LaTeX guide. To add one, put an object in the list of a topic file; the tests
 * then compile its example with only the packages it names, so a missing one shows at once.
 */
export interface Entry {
  /** Unique, lower case, words joined with dashes. */
  id: string
  title: string
  /** The commands or environments this page is about, separated by spaces. Shown in lists and searched. */
  names?: string
  /** Plain English, with code between backticks. A blank line starts a new paragraph. */
  text: string
  code?: string
  /** Where the example goes. Without this it is part of the document's text. */
  place?: 'preamble' | 'whole file' | '.bib file' | 'elsewhere'
  /** The example is only the inside of a formula. */
  maths?: true
  /** Packages the example needs, in the order they should load. */
  needs?: string[]
  /** Other lines the example needs before \begin{document}. */
  preamble?: string
  /** Document classes the example works in, when it does not work in all of them. */
  classes?: string[]
  /** The example does not work with pdfLaTeX. */
  engine?: 'xelatex' | 'lualatex'
  /** Other words a reader may search for. */
  words?: string
  /** Ids of related pages. */
  see?: string[]
  /** Heading inside the topic. */
  group?: string
  /** The character a symbol command prints. */
  symbol?: string
  /** For errors and warnings: the messages this page explains. */
  matches?: RegExp
  /** A document, or text for one, that gives the message. */
  wrong?: string
  /** Why the tests do not compile this example. */
  untested?: string
}

export interface Topic { id: string; title: string; entries: Entry[] }

/** Lets examples be written with single backslashes. */
export const tex = String.raw

export const withChapters = ['report', 'book', 'scrreprt', 'scrbook', 'memoir']
