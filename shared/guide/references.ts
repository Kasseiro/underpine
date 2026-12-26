import { tex, type Entry, type Topic } from './entry.ts'

export const crossrefs: Topic = { id: 'crossrefs', title: 'Cross-references and links', entries: [
  { id: 'references', title: 'Refer to a figure, table or section', names: tex`\label \ref \pageref`, text: 'Name the place with `\\label` and refer to it with `\\ref`. In a figure or table, the label goes after the caption. Prefixes such as `fig:` and `sec:` keep names apart.', code: tex`\section{Method}
\label{sec:method}
Section~\ref{sec:method} starts on page~\pageref{sec:method}.`, words: 'cross reference link number crossref point to', see: ['clever-references', 'warning-undefined-reference', 'equation', 'fixed-space'] },
  { id: 'clever-references', title: 'References that name the thing', names: tex`\cref \Cref cleveref`, needs: ['amsmath', 'hyperref', 'cleveref'], text: '`\\cref` prints “fig. 1” or “section 2” by itself, and `\\Cref` starts with a capital. It also joins several references into one phrase. Load `cleveref` last.', code: tex`\begin{equation}
  \label{eq:one}
  a = b
\end{equation}
\Cref{eq:one} is short; see also \cref{eq:one}.`, words: 'automatic name type smart figure equation plural range', see: ['references', 'pkg-cleveref', 'package-order'] },
  { id: 'cref-names', title: 'Change the names that \\cref prints', names: tex`\crefname \Crefname`, place: 'preamble', needs: ['cleveref'], text: 'Give the singular and the plural. The option `capitalise` starts all names with a capital.', code: tex`\crefname{figure}{figure}{figures}
\Crefname{figure}{Figure}{Figures}`, words: 'abbreviation fig. eq. translate', see: ['clever-references'] },
  { id: 'autoref', title: 'References with names from hyperref', names: tex`\autoref \nameref`, needs: ['hyperref'], text: '`\\autoref` adds the kind of thing, and `\\nameref` prints the title of a section.', code: tex`\section{Results}
\label{sec:results}
\autoref{sec:results} is called \nameref{sec:results}.`, words: 'automatic title heading name', see: ['clever-references', 'references'] },
  { id: 'web-link', title: 'Link to a web address', names: tex`\url \href`, needs: ['hyperref'], text: '`\\url` prints the address and breaks it where needed. `\\href` puts a link on text. Load `xurl` if long addresses still run into the margin.', code: tex`\url{https://www.latex-project.org} or \href{https://ctan.org}{the package archive}`, words: 'hyperlink url website email mailto click', see: ['link-style', 'pkg-xurl', 'internal-link'] },
  { id: 'internal-link', title: 'Link to any place in the document', names: tex`\hypertarget \hyperlink \hyperref[]`, needs: ['hyperref'], text: 'Marks a spot and links to it with your own words.', code: tex`\hypertarget{start}{The story} begins here. Go back to \hyperlink{start}{the beginning}.`, words: 'anchor jump bookmark', see: ['references', 'web-link'] },
  { id: 'link-style', title: 'Colour of links', names: tex`\hypersetup colorlinks hidelinks`, place: 'preamble', needs: ['xcolor', 'hyperref'], text: 'By default links have a coloured frame on screen. `hidelinks` removes it, and `colorlinks` colours the text instead.', code: tex`\hypersetup{
  colorlinks = true,
  linkcolor = black,
  citecolor = teal!70!black,
  urlcolor = teal!70!black,
}`, words: 'remove red green box border color hyperlinks', see: ['pdf-details', 'web-link'] },
  { id: 'pdf-details', title: 'Title and author in the PDF', names: 'pdftitle pdfauthor', place: 'preamble', needs: ['hyperref'], text: 'Shown by PDF viewers and found by search tools.', code: tex`\hypersetup{
  pdftitle = {Title of the document},
  pdfauthor = {Your Name},
}`, words: 'metadata properties keywords', see: ['link-style', 'warning-pdf-string'] },
  { id: 'pdf-string', title: 'Maths in a heading', names: tex`\texorpdfstring`, needs: ['hyperref'], text: 'Bookmarks in a PDF hold plain text only. Give the heading as printed first and as plain text second.', code: tex`\section{The \texorpdfstring{$\alpha$}{alpha} particle}`, words: 'bookmark warning token section formula', see: ['warning-pdf-string', 'sections'] },
  { id: 'external-references', title: 'Refer to another document', names: tex`\externaldocument`, place: 'elsewhere', text: 'The `xr` package (`xr-hyper` together with `hyperref`) reads the labels of another document, for example a supplement. The other document must have been compiled, and its `.aux` file must be where this one can read it, so in Underpine it works only with a copy of that file in the project.', code: tex`\usepackage{xr}
\externaldocument{supplement}`, words: 'supplementary other file labels xr', see: ['references'], untested: 'It needs the output of another document.' },
] }

export const citations: Topic = { id: 'citations', title: 'Citations and bibliography', entries: [
  { id: 'biblatex-setup', title: 'Set up a bibliography', names: tex`biblatex \addbibresource \printbibliography`, place: 'whole file', text: 'Three parts: load `biblatex` with a style, name the `.bib` file, and print the list. Only works that you cite are listed. The References panel fills the `.bib` file for you.', code: tex`\documentclass{article}
\usepackage[english]{babel}
\usepackage{csquotes}
\usepackage[backend=biber, style=authoryear]{biblatex}
\addbibresource{references.bib}

\begin{document}
Programs are for people \autocite{knuth1984literate}.

\printbibliography
\end{document}`, words: 'reference list works cited literature sources biber start', see: ['cite-basic', 'citation-styles', 'bibtex-classic', 'pkg-biblatex', 'warning-undefined-citation'] },
  { id: 'cite-basic', title: 'Cite a source', names: tex`\cite \autocite \parencite`, needs: ['biblatex'], text: '`\\autocite` follows the style: brackets, a footnote or a number. `\\parencite` always gives brackets and `\\cite` none. The key is the one in your `.bib` file.', code: tex`Programs are for people \autocite{knuth1984literate}.`, words: 'reference citation brackets parenthesis author year', see: ['cite-in-text', 'cite-pages', 'cite-several', 'biblatex-setup'] },
  { id: 'cite-in-text', title: 'Author as part of the sentence', names: tex`\textcite`, needs: ['biblatex'], text: 'Prints the name in the text and the year in brackets.', code: tex`\textcite{knuth1984literate} argues that programs are for people.`, words: 'narrative citation name year citet', see: ['cite-basic', 'cite-author'] },
  { id: 'cite-pages', title: 'Page numbers and remarks', names: tex`\autocite[][]{}`, needs: ['biblatex'], text: 'One bracket holds the page. With two, the first is a remark before it. `biblatex` adds “p.” or “pp.” itself.', code: tex`\autocite[99]{knuth1984literate}, \autocite[see][97--99]{knuth1984literate}`, words: 'see prenote postnote page locator pp', see: ['cite-basic'] },
  { id: 'cite-several', title: 'Several sources at once', names: tex`\autocites \parencites`, needs: ['biblatex'], text: 'Separate the keys with commas. The plural form takes a page for each.', code: tex`\autocite{knuth1984literate,turing1950} or \autocites[99]{knuth1984literate}[433]{turing1950}`, words: 'multiple citations list', see: ['cite-basic', 'cite-pages'] },
  { id: 'cite-author', title: 'Only the author, year or title', names: tex`\citeauthor \citeyear \citetitle \fullcite`, needs: ['biblatex'], text: '`\\fullcite` prints the whole reference in the text.', code: tex`\citeauthor{turing1950} wrote \citetitle{turing1950} in \citeyear{turing1950}.`, words: 'name part full reference', see: ['cite-in-text'] },
  { id: 'cite-footnote', title: 'Cite in a footnote', names: tex`\footcite`, needs: ['biblatex'], text: 'With the package option `autocite=footnote`, `\\autocite` does the same everywhere.', code: tex`Programs are for people.\footcite[99]{knuth1984literate}`, words: 'footnote citation humanities', see: ['footnote', 'cite-basic'] },
  { id: 'nocite', title: 'List a source without citing it', names: tex`\nocite`, needs: ['biblatex'], text: '`\\nocite{*}` lists everything in the `.bib` file.', code: tex`\nocite{turing1950}`, words: 'uncited all references bibliography only', see: ['biblatex-setup'] },
  { id: 'citation-styles', title: 'Choose a citation style', names: 'style=', place: 'preamble', text: 'Set it when loading `biblatex`. Built in: `numeric`, `numeric-comp` (joins numbers), `alphabetic`, `authoryear`, `authoryear-comp`, `authortitle` and `verbose` (full reference in footnotes). In TeX Live as add-ons: `apa`, `ieee`, `nature`, `science`, `mla`, `chicago-authordate`, `chicago-notes`, `chem-acs`, `phys` and more.', code: tex`\usepackage{csquotes}
\usepackage[backend=biber, style=ieee]{biblatex}`, words: 'bibliography style reference apa ieee mla chicago harvard vancouver nature numeric author-year format', see: ['apa-style', 'biblatex-options', 'biblatex-setup'] },
  { id: 'apa-style', title: 'APA style', names: 'style=apa', place: 'preamble', text: 'Follows the seventh edition. Load `babel` with your language first.', code: tex`\usepackage[american]{babel}
\usepackage{csquotes}
\usepackage[backend=biber, style=apa]{biblatex}`, words: 'psychology seventh 7th american psychological', see: ['citation-styles'] },
  { id: 'biblatex-options', title: 'Useful biblatex options', names: 'sorting= maxbibnames= giveninits= doi=', place: 'preamble', text: '`sorting=none` lists sources in the order cited, `nyt` by name, year and title. `maxbibnames` says how many authors are listed before “et al.”, `giveninits` shortens first names, and `url=false` or `doi=false` hides those fields.', code: tex`\usepackage{csquotes}
\usepackage[backend=biber, style=numeric-comp, sorting=none, maxbibnames=10, giveninits=true, url=false]{biblatex}`, words: 'order of citation et al initials hide url doi isbn sort', see: ['citation-styles', 'bibliography-heading'] },
  { id: 'bibliography-heading', title: 'Heading of the bibliography', names: tex`\printbibliography[heading=]`, needs: ['biblatex'], text: '`bibintoc` adds it to the table of contents and `bibnumbered` numbers it. `title` changes the words.', code: tex`\printbibliography[heading=bibintoc, title={Works cited}]`, words: 'title references contents rename literature', see: ['split-bibliography', 'biblatex-setup'] },
  { id: 'split-bibliography', title: 'Divide the bibliography', names: tex`\printbibliography[type=]`, needs: ['biblatex'], text: 'Filter by `type`, or by a word in the `keywords` field of the entries.', code: tex`\printbibliography[type=article, heading=subbibliography, title={Articles}]
\printbibliography[nottype=article, heading=subbibliography, title={Other sources}]`, words: 'separate primary secondary sources categories keyword filter', see: ['bibliography-heading', 'bib-field-keywords'] },
  { id: 'bibliography-per-chapter', title: 'A bibliography for every chapter', names: 'refsection', needs: ['biblatex'], text: 'Citations inside a `refsection` have their own list.', code: tex`\begin{refsection}
  A part that cites \autocite{turing1950}.
  \printbibliography[heading=subbibliography]
\end{refsection}`, words: 'section chapter separate refsection local', see: ['split-bibliography'] },
  { id: 'bibtex-classic', title: 'Classic BibTeX', names: tex`\bibliographystyle \bibliography`, place: 'whole file', text: 'Older than `biblatex`, and still what many journals ask for. Standard styles are `plain`, `unsrt` (order of citation), `alpha` and `abbrv`. Do not combine it with `biblatex`.', code: tex`\documentclass{article}

\begin{document}
Programs are for people \cite{knuth1984literate}.

\bibliographystyle{plain}
\bibliography{references}
\end{document}`, words: 'bst plain unsrt alpha abbrv old journal', see: ['natbib', 'biblatex-setup'] },
  { id: 'natbib', title: 'Author and year with BibTeX', names: tex`natbib \citet \citep`, place: 'whole file', text: '`\\citet` puts the author in the sentence and `\\citep` everything in brackets. Common in journal templates.', code: tex`\documentclass{article}
\usepackage{natbib}

\begin{document}
\citet{knuth1984literate} says so \citep[see][p.~99]{knuth1984literate}.

\bibliographystyle{plainnat}
\bibliography{references}
\end{document}`, words: 'plainnat authoryear parenthetical', see: ['bibtex-classic', 'cite-in-text', 'pkg-natbib'] },
  { id: 'manual-bibliography', title: 'Bibliography typed by hand', names: tex`thebibliography \bibitem`, text: 'For a very short list. The number in braces is as wide as the widest label.', code: tex`Programs are for people \cite{knuth}.

\begin{thebibliography}{9}
  \bibitem{knuth} D. E. Knuth, Literate programming, 1984.
\end{thebibliography}`, words: 'without bib file manual', see: ['biblatex-setup'] },
] }

const types: [string, string, string, string, string?][] = [
  ['article', 'Journal article', 'Needs `author`, `title`, `journal` (or `journaltitle`) and `year` (or `date`).', tex`@article{turing1950,
  author  = {Turing, Alan M.},
  title   = {Computing Machinery and Intelligence},
  journal = {Mind},
  year    = {1950},
  volume  = {59},
  number  = {236},
  pages   = {433--460},
  doi     = {10.1093/mind/LIX.236.433},
}`, 'paper magazine newspaper'],
  ['book', 'Book', 'Needs `author` (or `editor`), `title`, `publisher` and `year`.', tex`@book{lamport1994,
  author    = {Lamport, Leslie},
  title     = {{LaTeX}: A Document Preparation System},
  edition   = {2},
  publisher = {Addison-Wesley},
  year      = {1994},
}`, 'monograph'],
  ['incollection', 'Chapter in an edited book', 'The chapter has its own author and title; `booktitle` and `editor` describe the book.', tex`@incollection{doe2020,
  author    = {Doe, Jane},
  title     = {Title of the Chapter},
  booktitle = {Title of the Book},
  editor    = {Smith, John},
  publisher = {Some Press},
  year      = {2020},
  pages     = {45--67},
}`, 'section edited volume anthology inbook'],
  ['inproceedings', 'Conference paper', '`booktitle` is the title of the proceedings.', tex`@inproceedings{roe2021,
  author    = {Roe, Richard and Doe, Jane},
  title     = {Title of the Paper},
  booktitle = {Proceedings of the Example Conference},
  year      = {2021},
  pages     = {1--10},
  publisher = {ACM},
}`, 'conference proceedings workshop talk'],
  ['phdthesis', 'Thesis', 'Use `mastersthesis` for a master’s thesis. In `biblatex` both are forms of `thesis`, which takes a `type`.', tex`@phdthesis{poe2019,
  author = {Poe, Paula},
  title  = {Title of the Thesis},
  school = {University of Somewhere},
  year   = {2019},
}`, 'dissertation doctoral masters mastersthesis'],
  ['techreport', 'Report', 'For reports and working papers. `biblatex` also calls it `report`.', tex`@techreport{example2022,
  author      = {{Example Institute}},
  title       = {Title of the Report},
  institution = {Example Institute},
  number      = {12},
  year        = {2022},
}`, 'technical working paper white paper government'],
  ['online', 'Website', 'A type of `biblatex`. With classic BibTeX, use `misc` with `howpublished` and `note`.', tex`@online{ctan2025,
  author  = {{CTAN team}},
  title   = {Comprehensive {TeX} Archive Network},
  url     = {https://ctan.org},
  urldate = {2025-03-14},
  year    = {2025},
}`, 'web page internet blog electronic www'],
  ['misc', 'Anything else', 'For preprints, data, letters and other works with no type of their own. `eprint` holds an arXiv number.', tex`@misc{roe2023,
  author      = {Roe, Richard},
  title       = {Title of the Preprint},
  year        = {2023},
  eprint      = {2301.00001},
  eprinttype  = {arxiv},
  eprintclass = {cs.CL},
}`, 'arxiv preprint other unpublished archiveprefix'],
  ['software', 'Software and data', 'Types of `biblatex`: `software` and `dataset`.', tex`@software{underpine2025,
  author  = {Example, Erin},
  title   = {Example Program},
  version = {1.2},
  year    = {2025},
  url     = {https://example.org},
}`, 'code program dataset github zenodo'],
  ['patent', 'Patent', 'A type of `biblatex`. `number` is the number of the patent.', tex`@patent{inventor2001,
  author = {Inventor, Ida},
  title  = {Method of Doing Something},
  number = {US1234567},
  date   = {2001-05-01},
}`, 'invention'],
]

const fields: [string, string, string, string, string?][] = [
  ['author', 'Names of authors', 'Separate people with `and`, never with commas. Write “Last, First”. Put an organisation in a second pair of braces so it is not split into first and last names.', tex`@article{names2020,
  author  = {van der Berg, Anna and Smith, John and {World Health Organization}},
  title   = {How to Write Names},
  journal = {Example Journal},
  year    = {2020},
}`, 'people editor and others et al organisation corporate name'],
  ['title', 'Capitals in titles', 'Some styles change titles to lower case. Braces protect what must stay in capitals.', tex`@article{caps2020,
  author  = {Smith, John},
  title   = {The History of {NASA} and {DNA} Research in {Finland}},
  journal = {Example Journal},
  year    = {2020},
}`, 'case protect braces lowercase uppercase acronym'],
  ['date', 'Dates', '`year` holds a year only. In `biblatex`, `date` takes `2020`, `2020-05` or `2020-05-17`, and ranges with a slash. `urldate` is the day you visited a page.', tex`@online{dates2020,
  author  = {Smith, John},
  title   = {A Page with Dates},
  date    = {2020-05-17},
  url     = {https://example.org},
  urldate = {2020-06-01},
}`, 'year month accessed visited no date'],
  ['doi', 'DOI, URL and arXiv number', 'Give the DOI alone, without the address in front. `biblatex` makes links of all three.', tex`@article{links2020,
  author     = {Smith, John},
  title      = {An Article with Links},
  journal    = {Example Journal},
  year       = {2020},
  doi        = {10.1000/182},
  url        = {https://example.org/article},
  eprint     = {2001.00001},
  eprinttype = {arxiv},
}`, 'identifier link eprint isbn'],
  ['keywords', 'Keywords', 'Not printed, but lets you split a bibliography.', tex`@book{primary1900,
  author    = {Old, Olive},
  title     = {An Old Book},
  publisher = {Old Press},
  year      = {1900},
  keywords  = {primary},
}`, 'filter tag group primary secondary'],
  ['crossref', 'Shared details', 'The child takes over missing fields from the entry it names, here the book. The parent may stand anywhere in the file with `biblatex`, but after its children with classic BibTeX.', tex`@incollection{part2020,
  author   = {Part, Pat},
  title    = {One Chapter},
  pages    = {1--20},
  crossref = {whole2020},
}
@collection{whole2020,
  editor    = {Whole, Wanda},
  title     = {The Whole Book},
  publisher = {Some Press},
  year      = {2020},
}`, 'inherit parent same book proceedings'],
  ['string', 'Abbreviations in the .bib file', 'Define a name once and use it without braces. `#` joins pieces.', tex`@string{exj = {Example Journal of Things}}
@article{abbreviated2020,
  author  = {Smith, John},
  title   = {A Title},
  journal = exj,
  year    = {2020},
}`, 'macro journal name variable @string'],
]

const bib = (group: string, prefix: string) => ([name, title, text, code, words]: [string, string, string, string, string?]): Entry => ({
  id: `${prefix}-${name}`, group, title, names: prefix === 'bib-type' || name === 'string' ? `@${name}` : name, text, code, place: '.bib file', words: `bibtex bib biblatex entry reference ${words ?? ''}`,
  see: prefix === 'bib-type' ? ['bib-field-author', 'bib-field-title', 'cite-basic'] : ['bib-type-article', 'cite-basic'],
})

export const bibliography: Topic = { id: 'bibliography', title: 'Entries in a .bib file', entries: [
  ...types.map(bib('Types of entry', 'bib-type')), ...fields.map(bib('Fields', 'bib-field')),
] }
