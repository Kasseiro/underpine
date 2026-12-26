import { bibliography, citations, crossrefs } from './references.ts'
import { code, tikz } from './drawing.ts'
import { long, slides } from './documents.ts'
import type { Entry, Topic } from './entry.ts'
import { errors } from './errors.ts'
import { figures, tables } from './floats.ts'
import { maths, units } from './maths.ts'
import { packages } from './packages.ts'
import { symbols } from './symbols.ts'
import { characters, formatting, language, layout, lists, structure } from './writing.ts'

export const topics: Topic[] = [
  structure, formatting, lists, characters, language, layout, figures, tables, maths, symbols, units, crossrefs,
  citations, bibliography, code, tikz, long, slides, packages, errors,
]
export const entries: Entry[] = topics.flatMap(t => t.entries)
export const byId = new Map(entries.map(e => [e.id, e]))
export const topicOf = new Map(topics.flatMap(t => t.entries.map(e => [e.id, t] as const)))
export type { Entry, Topic }
