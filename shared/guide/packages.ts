import { tex, type Entry, type Topic } from './entry.ts'

/** Name, what it is for, details, search words, related pages, and the lines to load it if they are not just \usepackage{name}. */
type Row = [string, string, string, string, string[], string?]

const groups: [string, Row[]][] = [
  ['Language and fonts', [
    ['fontenc', 'Font encoding', 'With `T1`, words with accents are hyphenated and can be copied from the PDF. For pdfLaTeX only; load a font that has this encoding, such as `lmodern`, or the letters may look rough on screen.', 'accents t1 copy', ['document-font', 'accents-text'], tex`\usepackage[T1]{fontenc}`],
    ['inputenc', 'Encoding of the source', 'Not needed any more: LaTeX has read files as UTF-8 since 2018. You will see it in older documents.', 'utf8 unicode old', ['error-unicode'], tex`\usepackage[utf8]{inputenc}`],
    ['lmodern', 'Latin Modern font', 'The usual LaTeX font in a version with many more letters and sizes. Load it with `fontenc`.', 'font computer modern', ['document-font', 'pkg-fontenc'], tex`\usepackage[T1]{fontenc}
\usepackage{lmodern}`],
    ['babel', 'Language of the document', 'Hyphenation, fixed words and typographic habits of the language. Load it early, before `csquotes` and `biblatex`.', 'translate hyphenation', ['babel'], tex`\usepackage[english]{babel}`],
    ['csquotes', 'Quotation marks', 'The right marks for the language. Load it after `babel`. `biblatex` asks for it.', 'quotes', ['quotation-marks']],
    ['microtype', 'Finer spacing', 'Lets letters hang slightly into the margin and stretch a little, which gives fewer hyphens and fewer lines that are too long. Nothing else to do than load it, after the fonts.', 'protrusion kerning typography better overfull', ['warning-overfull', 'hyphenation']],
    ['fontspec', 'Fonts installed on the computer', 'For XeLaTeX and LuaLaTeX only. Replaces `fontenc` and `inputenc`.', 'opentype xelatex lualatex', ['system-fonts']],
    ['textcomp', 'Extra text signs', 'Part of LaTeX itself since 2020, so there is no need to load it.', 'old symbols', ['text-signs']],
  ]],
  ['Layout', [
    ['geometry', 'Page margins', 'Sets the paper and the margins. Do not use it with journal classes, which fix the layout.', 'margin paper', ['page-margins'], tex`\usepackage[margin=2.5cm]{geometry}`],
    ['setspace', 'Line spacing', 'One-and-a-half or double spacing without spreading footnotes and captions.', 'double', ['line-spacing']],
    ['parskip', 'Space between paragraphs', 'Space instead of an indent. Load it before packages that change lists or headings.', 'indent', ['paragraph-spacing']],
    ['fancyhdr', 'Headers and footers', 'Three fields at the top and three at the bottom.', 'header footer', ['headers-footers']],
    ['titlesec', 'Style of headings', 'Changes font, spacing and layout of headings. Not for KOMA-Script classes.', 'section chapter', ['heading-style', 'chapter-heading-style']],
    ['tocloft', 'Style of the table of contents', 'Fonts, dots and spacing in the lists at the front. It clashes with `titletoc`.', 'contents toc', ['table-of-contents']],
    ['multicol', 'Several columns', 'Any number of columns on part of a page, with equal height.', 'columns', ['columns']],
    ['enumitem', 'Style of lists', 'Labels, spacing and numbers of lists. Do not load it in `beamer`, whose own lists it breaks.', 'enumerate itemize', ['list-labels', 'list-spacing', 'list-resume']],
    ['footmisc', 'Placement of footnotes', 'Options such as `bottom`, `para` and `perpage` change how footnotes are set.', 'footnotes per page', ['footnote'], tex`\usepackage[bottom]{footmisc}`],
    ['pdflscape', 'Pages on their side', 'Turned pages that the PDF viewer also shows turned.', 'landscape rotate', ['landscape-page']],
    ['lineno', 'Line numbers', 'For manuscripts under review.', 'review', ['line-numbers']],
    ['tcolorbox', 'Coloured boxes', 'Boxes with titles and frames, also for theorems and code. With `breakable` they may cross pages.', 'frame callout', ['coloured-box'], tex`\usepackage[most]{tcolorbox}`],
  ]],
  ['Maths and science', [
    ['amsmath', 'The base for maths', 'Aligned equations, matrices, cases and better spacing. Load it in every document with formulas, before `hyperref` and `cleveref`.', 'equations ams', ['align', 'matrix', 'cases']],
    ['amssymb', 'More symbols', 'Hundreds of symbols and the letters ℝ, ℕ, ℂ. It loads `amsfonts`.', 'symbols blackboard', ['blackboard-bold', 'symbol-geqslant']],
    ['amsthm', 'Theorems and proofs', 'Load it after `amsmath`.', 'theorem proof', ['theorem', 'proof', 'theorem-styles']],
    ['mathtools', 'Additions to amsmath', 'Paired brackets, `\\coloneqq`, small matrices and fixes. It loads `amsmath`.', 'amsmath extension', ['paired-delimiters', 'small-matrix']],
    ['bm', 'Bold maths', 'Bold Greek letters and signs. Load it after packages that change maths fonts.', 'bold', ['bold-maths']],
    ['siunitx', 'Numbers and units', 'Units, uncertainty and columns that line up at the decimal point. It gives way when `physics` is loaded and does not define `\\qty` then.', 'si units', ['quantities', 'number-columns']],
    ['physics', 'Shortcuts for physics', 'Short commands for derivatives, vectors and quantum states. It redefines many common commands, among them `\\qty` of `siunitx`; `derivative` and `braket` do the same with fewer surprises.', 'derivative bra ket', ['derivative-package', 'pkg-siunitx']],
    ['mhchem', 'Chemical formulas', 'Formulas and reactions typed almost as spoken.', 'chemistry', ['chemistry'], tex`\usepackage[version=4]{mhchem}`],
    ['cancel', 'Struck-out terms', 'Diagonal lines through parts of a formula.', 'strike', ['cancel-terms']],
    ['nicematrix', 'Matrix extras', 'Labels outside a matrix, blocks and colours. It needs two passes, which Underpine makes by itself.', 'matrix block label', ['matrix']],
  ]],
  ['Figures and tables', [
    ['graphicx', 'Pictures', 'Gives `\\includegraphics`. With pdfLaTeX it reads PDF, PNG and JPG.', 'image', ['figure', 'image-size']],
    ['xcolor', 'Colours', 'Named colours and mixes such as `blue!50!black`. The option `table` colours table rows. Give its options where it is loaded first, before `tikz` and similar packages.', 'color', ['colour-text', 'table-colour'], tex`\usepackage[dvipsnames, table]{xcolor}`],
    ['float', 'Figures exactly here', 'Adds the placement `[H]` and new kinds of floats.', 'placement', ['float-position']],
    ['caption', 'Style of captions', 'Fonts and spacing of captions, and captions outside floats.', 'legend', ['caption', 'caption-style']],
    ['subcaption', 'Subfigures', 'Parts (a) and (b) with their own captions. It replaces `subfig` and `subfigure` and does not work with them.', 'subfigure subfig', ['figures-side-by-side']],
    ['wrapfig', 'Text around figures', 'Works best in plain paragraphs.', 'wrap', ['wrap-figure']],
    ['placeins', 'Stop floats from wandering', 'Barriers that floats do not pass.', 'barrier', ['floats-stay'], tex`\usepackage[section]{placeins}`],
    ['booktabs', 'Good table lines', 'Lines with the right thickness and spacing. Meant for tables without vertical lines.', 'rules', ['table']],
    ['tabularx', 'Tables of a given width', 'Columns that share the width. It loads `array`.', 'width', ['wide-table']],
    ['longtable', 'Tables over several pages', 'Tables that break across pages.', 'multipage', ['long-table']],
    ['multirow', 'Cells over several rows', 'Merges cells downwards.', 'rowspan merge', ['merge-rows']],
    ['tikz', 'Drawings', 'Diagrams drawn with commands. It loads `graphicx` and `xcolor`.', 'pgf diagram', ['tikz-basics', 'tikz-nodes']],
    ['pgfplots', 'Plots', 'Graphs with axes, drawn with `tikz`. Set `compat` so the look stays the same.', 'chart graph', ['plot-function', 'plot-data'], tex`\usepackage{pgfplots}
\pgfplotsset{compat=1.18}`],
    ['pdfpages', 'Pages from other PDFs', 'Adds whole PDF pages.', 'attach', ['include-pdf']],
    ['svg', 'SVG pictures', 'Converts SVG files with Inkscape, which needs the right to run other programs. It is simpler to save the picture as a PDF.', 'inkscape vector shell escape', ['figure', 'minted']],
  ]],
  ['Citations and links', [
    ['biblatex', 'Bibliography', 'Citations and reference lists, sorted by the program Biber. Load `babel` and `csquotes` before it. It cannot be combined with `natbib` or `cite`.', 'citations biber', ['biblatex-setup', 'citation-styles'], tex`\usepackage{csquotes}
\usepackage[backend=biber, style=authoryear]{biblatex}`],
    ['natbib', 'Author-year citations with BibTeX', 'Often used by journals. For documents of your own, `biblatex` can do more.', 'citations bibtex', ['natbib']],
    ['cite', 'Tidy numbered citations', 'Sorts and joins numbers such as [2–5]. For classic BibTeX, and not together with `biblatex` or `natbib`.', 'numeric sort', ['bibtex-classic']],
    ['hyperref', 'Links and bookmarks', 'Makes references, citations and addresses clickable. It changes many commands, so load it after almost everything else. `cleveref`, `glossaries`, `algorithm` and `bookmark` come after it.', 'links last', ['web-link', 'link-style', 'package-order']],
    ['cleveref', 'References with names', 'Prints “figure 3” for you. It must come after `hyperref` and `amsmath`, and `\\newtheorem` lines after it.', 'cref', ['clever-references', 'cref-names']],
    ['xurl', 'Addresses that break anywhere', 'Stops long web addresses from running into the margin.', 'url break', ['web-link', 'warning-overfull']],
    ['bookmark', 'Better PDF bookmarks', 'Bookmarks are right after the first pass. Load it after `hyperref`.', 'outline', ['pdf-details']],
    ['varioref', 'References with pages', '`\\vref` adds “on the next page” when that is true. The order is `varioref`, `hyperref`, `cleveref`.', 'page', ['references']],
  ]],
  ['Code and algorithms', [
    ['listings', 'Code listings', 'Coloured code without outside programs.', 'source', ['code-listing', 'listing-style']],
    ['minted', 'Code coloured by Pygments', 'Prettier than `listings`, but must be allowed to run another program.', 'syntax', ['minted']],
    ['fancyvrb', 'Better verbatim', 'Verbatim text with frames, numbers and font sizes.', 'verbatim', ['verbatim-frame']],
    ['algorithm', 'Float for algorithms', 'Gives algorithms a caption and a number. The steps come from `algpseudocode`. Load it after `hyperref`.', 'pseudocode', ['algorithm']],
    ['algpseudocode', 'Steps of an algorithm', 'Part of `algorithmicx`. Do not mix it with the older `algorithmic`.', 'pseudocode algorithmicx', ['algorithm', 'algorithm-while']],
    ['algorithm2e', 'Algorithms in another style', 'Does the float and the steps in one package. Clashes with `algorithm`.', 'pseudocode', ['algorithm2e'], tex`\usepackage[ruled, vlined]{algorithm2e}`],
  ]],
  ['Writing aids', [
    ['todonotes', 'Notes to yourself', 'Notes in the margin and a list of them.', 'todo', ['todo-notes']],
    ['lipsum', 'Dummy text', 'Paragraphs to try out a layout.', 'lorem', ['dummy-text']],
    ['xspace', 'Space after your own commands', 'Put `\\xspace` at the end of a command that stands for words, and the space after it is kept when it should be.', 'macro space', ['space-after-command', 'new-command']],
    ['glossaries', 'Glossary and abbreviations', 'Lists of terms, and full names on first use. Load it after `hyperref`.', 'acronym', ['glossary', 'acronyms']],
    ['appendix', 'Appendix headings', 'Adds a heading and an entry in the contents.', 'annex', ['appendix-package'], tex`\usepackage[toc, page]{appendix}`],
    ['comment', 'Hide blocks of source', 'Leaves out whole blocks.', 'hide', ['comments']],
    ['etoolbox', 'Tools for package writers', 'Tests, hooks and patches for commands. Many packages load it.', 'if patch programming', ['new-command']],
    ['subfiles', 'Chapters that compile alone', 'Each chapter borrows the preamble of the main file. Load it late.', 'split', ['subfiles', 'include-files']],
  ]],
]

export const packages: Topic = { id: 'packages', title: 'Packages', entries: groups.flatMap(([group, rows]) => rows.map(([name, title, text, words, see, code]): Entry => ({
  id: `pkg-${name}`, group, title: `${name}: ${title[0].toLowerCase()}${title.slice(1)}`, names: name, text, words: `package ${words}`, see, place: 'preamble',
  code: code ?? tex`\usepackage`+`{${name}}`, ...(name === 'fontspec' && { engine: 'xelatex' as const }), ...(name === 'minted' && { untested: 'It has to run another program.' }),
}))) }
