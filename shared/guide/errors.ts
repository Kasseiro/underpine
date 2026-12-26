import { tex, type Topic } from './entry.ts'

export const errors: Topic = { id: 'errors', title: 'Errors and warnings', entries: [
  { id: 'reading-errors', group: 'Start here', title: 'How to read an error', text: 'Fix the first error and compile again; the others are often only its consequences. The line number is where TeX noticed the problem, so the cause can be a little higher up, such as a brace that was never closed.\n\nIf nothing helps, move `\\end{document}` up until the error goes away. The cause is in the last part you cut off.', words: 'debug find problem fix compile failed broken help', see: ['error-undefined-command', 'error-missing-brace', 'error-runaway'] },

  { id: 'error-undefined-command', group: 'Errors', title: 'Undefined control sequence', matches: /^Undefined (control sequence|command)/i, text: 'TeX does not know this command. Either it is misspelt (`\\textbold` for `\\textbf`), or the package that defines it is not loaded. Search the guide for the command to see which package it needs.', wrong: tex`\textbold{important}`, code: tex`\textbf{important}`, words: 'undefined command unknown not defined misspelled typo missing package', see: ['use-package', 'new-command'] },
  { id: 'error-undefined-environment', group: 'Errors', title: 'Environment undefined', matches: /^Environment .* undefined/i, text: 'The name after `\\begin` is misspelt or belongs to a package that is not loaded, as `align` does to `amsmath`.', wrong: tex`\begin{align}
  a &= b
\end{align}`, code: tex`\begin{align}
  a &= b
\end{align}`, needs: ['amsmath'], words: 'unknown environment begin theorem align', see: ['use-package', 'theorem'] },
  { id: 'error-missing-dollar', group: 'Errors', title: 'Missing $ inserted', matches: /^Missing \$ inserted/i, text: 'Something that only works in maths stands in ordinary text: `_`, `^`, or a command such as `\\alpha`. Put dollar signs around a formula. If the character belongs to the text, write `\\_`. An empty line inside a formula gives the same message.', wrong: tex`Open the file my_data.csv when x^2 is large.`, code: tex`Open the file my\_data.csv when $x^2$ is large.`, words: 'underscore math mode caret dollar', see: ['special-characters', 'inline-maths'] },
  { id: 'error-missing-brace', group: 'Errors', title: 'Missing } or { inserted, extra }', matches: /^(Missing [{}] inserted|Extra \}, or forgotten|Too many \}'s|Argument of .* has an extra \})/i, text: 'Braces do not pair up. Click next to a brace in the editor to see its partner. Text meant to show braces needs `\\{` and `\\}`.', wrong: tex`$\frac{1}{2}}$`, code: tex`$\frac{1}{2}$ and \{braces\}`, words: 'curly bracket unbalanced forgotten closing', see: ['reading-errors', 'error-runaway'] },
  { id: 'error-runaway', group: 'Errors', title: 'Paragraph ended before the command was complete', matches: /^(Paragraph ended before|Runaway argument|File ended while scanning|Forbidden control sequence found)/i, text: 'A closing brace is missing. TeX read on to the next empty line, or to the end of the file, looking for it.', wrong: tex`\textit{This is never closed.

A new paragraph.`, code: tex`\textit{This is closed.}

A new paragraph.`, words: 'runaway argument scanning use of file ended missing brace', see: ['error-missing-brace'] },
  { id: 'error-begin-end', group: 'Errors', title: 'Begin and end do not match', matches: /^(\\begin\{.*\} on input line \d+ ended by|\\begin\{.*\} ended by|Extra \\endgroup)/i, text: 'An environment is closed by the wrong name, not closed at all, or closed in the wrong order. The inner one has to end first.', wrong: tex`\begin{center}
  \begin{itemize}
    \item Text
\end{center}`, code: tex`\begin{center}
  \begin{itemize}
    \item Text
  \end{itemize}
\end{center}`, words: 'ended by mismatch environment not closed nesting', see: ['reading-errors'] },
  { id: 'error-misplaced-alignment', group: 'Errors', title: 'Misplaced alignment tab character &', matches: /^Misplaced alignment tab/i, text: '`&` separates columns in tables and aligned equations. In ordinary text, write `\\&`.', wrong: tex`Research & Development`, code: tex`Research \& Development`, words: 'ampersand and sign escape &', see: ['special-characters', 'table'] },
  { id: 'error-extra-tab', group: 'Errors', title: 'Extra alignment tab', matches: /^Extra alignment tab/i, text: 'A row has more cells than the table has columns. Add a column to the specification, or look for a missing `\\\\` at the end of the row before.', wrong: tex`\begin{tabular}{ll}
  a & b & c \\
\end{tabular}`, code: tex`\begin{tabular}{lll}
  a & b & c \\
\end{tabular}`, words: 'too many columns ampersand table changed to cr', see: ['table', 'matrix'] },
  { id: 'error-noalign', group: 'Errors', title: 'Misplaced \\noalign or \\omit', matches: /^Misplaced \\(noalign|omit)/i, text: 'A line such as `\\hline` or `\\midrule` must come straight after `\\\\`, and `\\multicolumn` must be the first thing in its cell.', wrong: tex`\begin{tabular}{ll}
  a & b
  \hline
\end{tabular}`, code: tex`\begin{tabular}{ll}
  a & b \\
  \hline
\end{tabular}`, words: 'hline toprule midrule table row end', see: ['table', 'merge-columns'] },
  { id: 'error-no-line-to-end', group: 'Errors', title: 'There is no line here to end', matches: /^There's no line here to end/i, text: '`\\\\` stands where no line has begun, for example after an empty line. For space, use `\\vspace` or `\\bigskip`.', wrong: tex`A paragraph.

\\ Another one.`, code: tex`A paragraph.

\bigskip
Another one.`, words: 'newline backslash blank line', see: ['line-break', 'vertical-space'] },
  { id: 'error-missing-item', group: 'Errors', title: 'Something’s wrong, perhaps a missing \\item', matches: /perhaps a missing \\item/i, text: 'Text in a list comes before the first `\\item`, or the list is empty.', wrong: tex`\begin{itemize}
  First point
\end{itemize}`, code: tex`\begin{itemize}
  \item First point
\end{itemize}`, words: 'list itemize enumerate empty bibliography', see: ['bullet-list'] },
  { id: 'error-missing-number', group: 'Errors', title: 'Missing number, or illegal unit of measure', matches: /^(Missing number, treated as zero|Illegal unit of measure)/i, text: 'A length needs both a number and a unit, such as `2cm`. Zero needs one too: write `0pt`.', wrong: tex`Text\hspace{2}text`, code: tex`Text\hspace{2cm}text`, words: 'length unit pt inserted vspace width', see: ['lengths'] },
  { id: 'error-file-not-found', group: 'Errors', title: 'File not found', matches: /^File [`'].*\.(sty|cls|tex|ltx|bbx|cbx|lbx|def)' not found/i, text: 'For a `.sty` or `.cls` file, the package or class is misspelt or not installed. On Ubuntu, `texlive-latex-extra` and `texlive-science` hold most packages, and `texlive-fonts-extra` many fonts. For your own files, check the path from the main file, and that capitals match.', wrong: tex`\documentclass{article}
\usepackage{bookstabs}
\begin{document}
\end{document}`, code: tex`\usepackage{booktabs}`, place: 'preamble', words: 'sty cls missing package install cannot find class', see: ['use-package', 'include-files', 'error-image-not-found'] },
  { id: 'error-image-not-found', group: 'Errors', title: 'Picture not found', matches: /^(File [`'].*' not found|Unable to load picture)/i, text: 'Check the name, the folder, and capital letters. The path starts from the main file, not from the chapter you are in. Upload the picture to the project if it is not there yet.', wrong: tex`\documentclass{article}
\usepackage{graphicx}
\begin{document}
\includegraphics{no-such-picture}
\end{document}`, code: tex`\includegraphics[width=0.5\textwidth]{example-image}`, needs: ['graphicx'], words: 'image figure missing graphics path draft', see: ['figure', 'image-folder'] },
  { id: 'error-image-type', group: 'Errors', title: 'Unknown graphics extension', matches: /^(Unknown graphics extension|Cannot determine size of graphic)/i, text: 'pdfLaTeX reads PDF, PNG and JPG. Convert SVG, GIF, WebP and TIFF first; for drawings, PDF is best because it stays sharp.', wrong: tex`\documentclass{article}
\usepackage{graphicx}
\begin{document}
\includegraphics{picture.webp}
\end{document}`, words: 'svg gif webp tiff eps format bounding box boundingbox convert', see: ['figure', 'pkg-svg'] },
  { id: 'error-option-clash', group: 'Errors', title: 'Option clash for a package', matches: /^Option clash for package/i, text: 'The package is loaded twice with different options, perhaps by another package or by the class. Load it once, with all its options. If another package loads it, put your line first. If the class loads it, write `\\PassOptionsToPackage{options}{package}` before `\\documentclass`.', wrong: tex`\documentclass{article}
\usepackage{geometry}
\usepackage[margin=2cm]{geometry}
\begin{document}
\end{document}`, code: tex`\usepackage[margin=2cm]{geometry}`, place: 'preamble', words: 'loaded twice xcolor hyperref geometry options passoptions', see: ['use-package', 'package-order', 'pkg-xcolor'] },
  { id: 'error-already-defined', group: 'Errors', title: 'Command already defined', matches: /^(Command .* already defined|Command .*invalid in math mode.*defined)/i, text: 'Another package or LaTeX itself uses the name. Choose another one. `\\renewcommand` replaces the old meaning, which can break whatever relies on it.', wrong: tex`\newcommand{\section}{My section}`, code: tex`\newcommand{\mysection}{My section}`, words: 'newcommand renewcommand exists or name end illegal two packages same', see: ['new-command'] },
  { id: 'error-only-preamble', group: 'Errors', title: 'Can be used only in preamble', matches: /^Can be used only in preamble/i, text: 'Commands such as `\\usepackage` must come before `\\begin{document}`. An unexpected one often comes from a file with its own `\\documentclass` that is read with `\\input`: take its preamble out.', wrong: tex`\usepackage{booktabs}`, words: 'usepackage documentclass begin document move', see: ['minimal-document', 'include-files'] },
  { id: 'error-missing-begin', group: 'Errors', title: 'Missing \\begin{document}', matches: /^Missing \\begin\{document\}/i, text: 'There is text to print before `\\begin{document}`: often a stray letter in the preamble, or a settings line with a missing backslash.', wrong: tex`\documentclass{article}
usepackage{booktabs}
\begin{document}
Text
\end{document}`, code: tex`\documentclass{article}
\usepackage{booktabs}
\begin{document}
Text
\end{document}`, place: 'whole file', words: 'preamble text stray character', see: ['minimal-document'] },
  { id: 'error-double-superscript', group: 'Errors', title: 'Double superscript or subscript', matches: /^Double (super|sub)script/i, text: 'One letter has two powers or two indices. Put braces around what belongs together.', wrong: tex`$x^2^n$`, code: tex`$x^{2^n}$ or $(x^2)^n$`, words: 'power index prime twice', see: ['powers-and-indices'] },
  { id: 'error-extra-right', group: 'Errors', title: 'Missing or extra \\right', matches: /^(Missing \\right|Extra \\right|Missing delimiter)/i, text: 'Every `\\left` needs a `\\right` in the same formula, on the same line of an `align`, and before the next `&`. Close with `\\right.` for a bracket on one side only.', wrong: tex`$\left( \frac{1}{2}$`, code: tex`$\left( \frac{1}{2} \right)$`, words: 'left bracket parenthesis delimiter inserted', see: ['brackets'] },
  { id: 'error-math-mode-only', group: 'Errors', title: 'Command allowed only in math mode', matches: /(allowed only in math mode|Bad math environment delimiter|Display math should end with)/i, text: 'A maths command stands in text, or the signs that start and end a formula do not match, for example `\\[` closed by `$`.', wrong: tex`\[ a = b \] \]`, code: tex`\[ a = b \]`, words: 'delimiter bracket dollar should end with', see: ['inline-maths', 'display-maths'] },
  { id: 'error-unicode', group: 'Errors', title: 'Unicode character not set up', matches: /^(Unicode character |Invalid UTF-8 byte)/i, text: 'The font has no such character. Use the command for it, as `$\\alpha$` for α, or give it a meaning with `\\newunicodechar`. Another way is to compile with XeLaTeX or LuaLaTeX. Hidden characters pasted from a web page or Word also cause this: delete and retype that spot. “Invalid UTF-8” means the file was saved in another encoding.', wrong: tex`The angle α`, code: tex`The angle $\alpha$`, words: 'utf8 utf-8 inputenc special character emoji pasted invisible encoding', see: ['accents-text', 'unicode-maths'] },
  { id: 'error-too-many-floats', group: 'Errors', title: 'Too many unprocessed floats', matches: /^(Too many unprocessed floats|Float\(s\) lost|Not in outer par mode)/i, text: 'Many figures are waiting for a place. Allow more places with `[htbp]`, or print those that wait with `\\clearpage`. “Not in outer par mode” means a figure or table stands inside a box, such as `minipage`, where it cannot float.', wrong: tex`\fbox{\begin{figure} A picture \end{figure}}`, code: tex`\begin{figure}[htbp]
  \centering
  \fbox{A picture}
  \caption{A frame inside the figure}
\end{figure}
\clearpage`, words: 'figures lost queue minipage tcolorbox', see: ['float-position', 'floats-stay', 'page-break'] },
  { id: 'error-caption-outside', group: 'Errors', title: '\\caption outside float', matches: /^\\caption outside float/i, text: 'A caption needs a figure or table around it. Outside one, use `\\captionof` and say which kind it is.', wrong: tex`\begin{center}
  \caption{A picture}
\end{center}`, code: tex`\begin{center}
  \captionof{figure}{A picture}
\end{center}`, needs: ['caption'], words: 'figure table center', see: ['caption'] },
  { id: 'error-verb', group: 'Errors', title: '\\verb in an argument', matches: /^\\verb (illegal in argument|ended by end of line)/i, text: '`\\verb` cannot stand inside a heading, a footnote or a caption, and has to end on the line where it starts. Use `\\texttt` and write special characters with a backslash.', wrong: tex`\footnote{See \verb|a_b|.}\textbf{\verb|a_b|}`, code: tex`\footnote{See \texttt{a\_b}.}`, words: 'verbatim footnote code', see: ['inline-code', 'monospace'] },
  { id: 'error-shell-escape', group: 'Errors', title: 'Needs shell escape', matches: /(shell.escape|You must invoke LaTeX with the|write18)/i, text: 'A package such as `minted` or `svg` wants to run another program. Underpine does not allow that at first, because a document could then do anything on your computer. If you trust every file in the project, allow it in Settings. For code, `listings` works without it.', words: 'minted svg pygments write18 trust security', see: ['minted', 'code-listing'] },
  { id: 'error-unknown-language', group: 'Errors', title: 'Unknown language', matches: /^(Unknown option .*(language|babel|Either you misspelled it)|You haven't (defined|loaded) the language|Unknown language)/i, text: 'The language is misspelt, or its package is not installed. On Ubuntu they are in packages such as `texlive-lang-european` and `texlive-lang-german`. Adding `provide=*` often works without installing anything.', wrong: tex`\documentclass{article}
\usepackage[klingon]{babel}
\begin{document}
\end{document}`, code: tex`\usepackage[finnish, provide=*]{babel}`, place: 'preamble', words: 'babel ldf option missing install', see: ['babel', 'babel-no-language'] },
  { id: 'error-tikz-semicolon', group: 'Errors', title: 'TikZ: did you forget a semicolon?', matches: /(Giving up on this path|Did you forget a semicolon|I (did not|do not) know the key|No shape named)/i, text: 'Every command in a drawing ends with a semicolon. “I do not know the key” means a misspelt option or a library that is not loaded, such as `positioning` for `right=of`. “No shape named” means a node was used before it was given that name.', wrong: tex`\documentclass{article}
\usepackage{tikz}
\begin{document}
\begin{tikzpicture}
  \draw (0,0) -- (1,1)
  \draw (1,0) -- (0,1);
\end{tikzpicture}
\end{document}`, code: tex`\begin{tikzpicture}
  \draw (0,0) -- (1,1);
  \draw (1,0) -- (0,1);
\end{tikzpicture}`, needs: ['tikz'], words: 'pgfkeys key library path node pgf', see: ['tikz-basics', 'tikz-nodes'] },
  { id: 'error-dimension-too-large', group: 'Errors', title: 'Dimension too large', matches: /^(Dimension too large|Arithmetic overflow)/i, text: 'TeX cannot handle lengths over about 5.7 metres. In plots, values between steps get too big: limit the domain, or scale the data. In TikZ, check for coordinates in the hundreds.', wrong: tex`\hspace{99999cm}`, words: 'overflow arithmetic pgfplots big number', see: ['plot-function', 'lengths'] },
  { id: 'error-capacity', group: 'Errors', title: 'TeX capacity exceeded', matches: /^TeX capacity exceeded/i, text: 'Usually a command that calls itself for ever. Look at your latest `\\newcommand` or `\\renewcommand`. Very large TikZ pictures can also use up the memory; LuaLaTeX has more.', wrong: tex`\newcommand{\loops}{x\loops{}x}\loops`, code: tex`\let\oldemph\emph
\renewcommand{\emph}[1]{\oldemph{\bfseries #1}}`, place: 'preamble', words: 'memory loop recursion infinite endless main memory input stack', see: ['new-command'] },
  { id: 'error-bibliography-syntax', group: 'Errors', title: 'Error in the .bib file', matches: /(syntax error|I was expecting a|Repeated entry|Bibliography, line)/i, text: 'An entry is missing a comma after a field, a closing brace, or its key. The mistake is often in the entry before the line named. The same key used twice also gives an error.', code: tex`@book{key2020,
  author = {Smith, John},
  title  = {A Title},
  year   = {2020},
}`, place: '.bib file', words: 'biber bibtex comma brace duplicate key', see: ['bib-type-article', 'bib-field-author'] },
  { id: 'error-citation-commands', group: 'Errors', title: 'Commands of biblatex and BibTeX mixed', matches: /(style file for biblatex|\\bibliographystyle.*(invalid|ignored|not)|Incompatible package '?(natbib|cite|biblatex))/i, text: '`biblatex` uses `\\addbibresource` and `\\printbibliography`. Classic BibTeX uses `\\bibliographystyle` and `\\bibliography`. Choose one set, and do not load `natbib` or `cite` with `biblatex`.', wrong: tex`\documentclass{article}
\usepackage{natbib}
\usepackage{biblatex}
\begin{document}
\end{document}`, code: tex`\usepackage{csquotes}
\usepackage[backend=biber, style=authoryear]{biblatex}`, place: 'preamble', words: 'incompatible natbib bibliographystyle', see: ['biblatex-setup', 'bibtex-classic'] },
  { id: 'error-emergency-stop', group: 'Errors', title: 'Emergency stop', matches: /^(Emergency stop|No pages of output|==> Fatal error)/i, text: 'TeX gave up. Often `\\end{document}` is missing, or an earlier error could not be passed. Look at the errors above it, or at the end of the full log.', wrong: tex`\documentclass{article}
\begin{document}
Text without an end.`, code: tex`\documentclass{article}
\begin{document}
Text with an end.
\end{document}`, place: 'whole file', words: 'fatal end of file missing end document no pdf', see: ['reading-errors'] },

  { id: 'warning-overfull', group: 'Warnings', title: 'Overfull \\hbox', matches: /^Overfull \\hbox/i, text: 'A line sticks out into the margin by the width given. A few points are hard to see. For more, reword the sentence, allow a word to divide with `\\-`, or load `microtype`. For web addresses use `xurl`; for wide tables, `tabularx`; for long formulas, `multline`. `\\sloppy` or `\\emergencystretch` lets TeX leave wider spaces instead.', code: tex`\setlength{\emergencystretch}{2em}`, wrong: tex`\noindent\rule{1.1\textwidth}{1pt}`, place: 'preamble', words: 'too wide margin line long sticks out badness', see: ['pkg-microtype', 'hyphenation', 'pkg-xurl', 'wide-table', 'long-equation'] },
  { id: 'warning-underfull', group: 'Warnings', title: 'Underfull \\hbox or \\vbox', matches: /^Underfull/i, text: 'Spaces on a line, or between lines on a page, are stretched more than TeX likes. Usually harmless. A common cause is `\\\\` at the end of a paragraph: use an empty line instead. For pages, `\\raggedbottom` lets the bottom edge vary.', wrong: tex`A short line. \\

Next.`, code: tex`A short line.

Next.`, words: 'badness 10000 stretched loose raggedbottom', see: ['line-break', 'paragraphs'] },
  { id: 'warning-undefined-reference', group: 'Warnings', title: 'Undefined reference', matches: /^(Reference .* undefined|There were undefined references|Label\(s\) may have changed|Hyper reference .* undefined|Rerun to get)/i, text: 'No `\\label` has this name, so “??” is printed. Check the spelling, and that the file with the label is part of the document. It also shows while only one chapter is compiled, and for a moment after a new label, until the next pass.', wrong: tex`See Section~\ref{sec:nowhere}.`, code: tex`\section{Somewhere}
\label{sec:somewhere}
See Section~\ref{sec:somewhere}.`, words: 'question marks ?? label ref rerun cross-references right', see: ['references'] },
  { id: 'warning-undefined-citation', group: 'Warnings', title: 'Undefined citation', matches: /^(Citation .* undefined|There were undefined citations|Please \(re\)run Biber|I didn't find a database entry|Empty bibliography|Didn't find a database entry|The following entry could not be found)/i, text: 'The key is not in a `.bib` file that the document loads. Check it in the References panel under Missing, and check that `\\addbibresource` names the right file, with its ending `.bib`.', wrong: tex`\cite{nobody}`, words: 'question marks bold key missing reference bibliography empty', see: ['biblatex-setup', 'cite-basic'] },
  { id: 'warning-multiply-defined', group: 'Warnings', title: 'Label multiply defined', matches: /^(Label .* multiply defined|There were multiply-defined labels)/i, text: 'Two places have the same `\\label`, often after copying a figure. References go to the last one. Rename one of them.', wrong: tex`\section{A}\label{sec:a}
\section{B}\label{sec:a}`, code: tex`\section{A}\label{sec:a}
\section{B}\label{sec:b}`, words: 'duplicate label twice copied', see: ['references'] },
  { id: 'warning-float-h', group: 'Warnings', title: 'h float specifier changed to ht', matches: /float specifier changed/i, text: 'With only `[h]`, LaTeX found no room here and allows the top of a page too. Write `[htbp]` to begin with, or `[H]` with the `float` package if it must be here.', code: tex`\begin{figure}[htbp]
  \centering
  A picture
  \caption{Placed where it fits}
\end{figure}`, words: 'placement here figure position', see: ['float-position'] },
  { id: 'warning-font-shape', group: 'Warnings', title: 'Font shape undefined', matches: /^(Font shape .* undefined|Some font shapes were not available|Size substitutions|Font shape .* in size)/i, text: 'The font lacks this combination, such as bold small capitals, so a similar one is used. If the result looks right you can ignore it. A font with more shapes, such as Latin Modern, may help.', wrong: tex`\texttt{\textbf{\textsc{Words}}}`, code: tex`\usepackage[T1]{fontenc}
\usepackage{lmodern}`, place: 'preamble', words: 'substitution not available bold small caps size', see: ['document-font', 'pkg-lmodern'] },
  { id: 'warning-headheight', group: 'Warnings', title: '\\headheight is too small', matches: /\\headheight is too small/i, text: 'The header made with `fancyhdr` is taller than the room for it. Set the height that the message suggests.', wrong: tex`\documentclass[12pt]{article}
\usepackage{fancyhdr}
\pagestyle{fancy}
\begin{document}
Text
\end{document}`, code: tex`\setlength{\headheight}{15pt}`, place: 'preamble', words: 'fancyhdr header height', see: ['headers-footers'] },
  { id: 'warning-pdf-string', group: 'Warnings', title: 'Token not allowed in a PDF string', matches: /Token not allowed in a PDF string/i, text: 'A heading has maths or a command that PDF bookmarks cannot show. Give a plain version with `\\texorpdfstring`. The printed page is not affected.', wrong: tex`\documentclass{article}
\usepackage{hyperref}
\begin{document}
\section{The $\alpha$ case}
\end{document}`, code: tex`\section{The \texorpdfstring{$\alpha$}{alpha} case}`, needs: ['hyperref'], words: 'bookmark hyperref heading math removing unicode', see: ['pdf-string'] },
  { id: 'warning-marginpar', group: 'Warnings', title: 'Marginpar moved', matches: /^Marginpar on page/i, text: 'Two notes in the margin would overlap, so one was moved down. This is common with `todonotes` and harmless.', wrong: tex`\marginpar{A note over \\ two lines}\marginpar{Another note}`, words: 'margin note todo', see: ['margin-note', 'todo-notes'] },
  { id: 'warning-csquotes', group: 'Warnings', title: 'csquotes is missing', matches: /csquotes/i, text: '`biblatex` with `babel` wants `csquotes` for the right quotation marks. Load it after `babel`.', wrong: tex`\documentclass{article}
\usepackage[english]{babel}
\usepackage{biblatex}
\begin{document}
\end{document}`, code: tex`\usepackage{csquotes}`, place: 'preamble', words: 'biblatex babel polyglossia recommended', see: ['quotation-marks', 'pkg-csquotes'] },
] }

/** The page that explains a message from the compiler. */
export const explain = (message: string) => errors.entries.find(e => e.matches?.test(message))
