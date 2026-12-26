import { tex, withChapters, type Topic } from './entry.ts'

export const structure: Topic = { id: 'structure', title: 'Document structure', entries: [
  { id: 'minimal-document', title: 'The smallest document', names: tex`\documentclass \begin{document}`, place: 'whole file',
    text: 'Every document names a class, may load packages, and has its text between `\\begin{document}` and `\\end{document}`. The part before that is called the preamble.',
    code: tex`\documentclass{article}

\begin{document}
Hello, world.
\end{document}`, words: 'start begin skeleton hello world basic template preamble', see: ['document-classes', 'use-package', 'title-block'] },
  { id: 'document-classes', title: 'Document classes', names: tex`\documentclass`, place: 'whole file',
    text: 'The class sets the overall design. `article` suits papers and has no chapters. `report` and `book` have chapters; `book` is set for two-sided printing. `beamer` makes slides and `letter` makes letters. Journals and universities often supply their own class.',
    code: tex`\documentclass[11pt,a4paper]{report}

\begin{document}
\chapter{Introduction}
Text of the first chapter.
\end{document}`, words: 'article report book letter memoir koma scrartcl type kind of document', see: ['class-options', 'koma-classes', 'journal-classes', 'beamer-start'] },
  { id: 'class-options', title: 'Class options', names: tex`\documentclass`, place: 'whole file',
    text: 'Options go in square brackets. Common ones are the text size (`10pt`, `11pt`, `12pt`), the paper (`a4paper`, `letterpaper`), `twocolumn`, `twoside`, `titlepage`, and `draft`, which marks lines that are too long and leaves out pictures.',
    code: tex`\documentclass[12pt,a4paper,twoside]{article}

\begin{document}
Text set at 12 points for two-sided A4 paper.
\end{document}`, words: 'font size paper a4 letter two column sided landscape draft 12pt', see: ['font-size-document', 'page-margins'] },
  { id: 'koma-classes', title: 'KOMA-Script classes', names: 'scrartcl scrreprt scrbook', place: 'whole file',
    text: 'KOMA-Script has replacements for the standard classes: `scrartcl` for `article`, `scrreprt` for `report` and `scrbook` for `book`. They follow European conventions and are easier to adjust through options.',
    code: tex`\documentclass[parskip=half,fontsize=11pt]{scrartcl}

\begin{document}
\section{Introduction}
Paragraphs are separated by half a line instead of an indent.
\end{document}`, words: 'european german scrartcl' , see: ['document-classes'] },
  { id: 'journal-classes', title: 'Journal and conference classes', names: 'IEEEtran acmart elsarticle llncs revtex4-2', place: 'whole file',
    text: 'Publishers supply a class that sets their layout. TeX Live includes `IEEEtran` (IEEE), `acmart` (ACM), `elsarticle` (Elsevier), `llncs` (Springer proceedings) and `revtex4-2` (American Physical Society). Use the version the publisher links to if it is newer, and avoid packages that change the layout, such as `geometry`.',
    code: tex`\documentclass[conference]{IEEEtran}

\begin{document}
\title{Paper title}
\author{\IEEEauthorblockN{First Author}\IEEEauthorblockA{University}}
\maketitle

\begin{abstract}
A short summary.
\end{abstract}

\section{Introduction}
Text of the paper.
\end{document}`, words: 'ieee acm elsevier springer lncs aps submission publisher template', see: ['document-classes'] },
  { id: 'use-package', title: 'Load a package', names: tex`\usepackage`, place: 'preamble',
    text: 'Packages add commands. Load them in the preamble, once each, with options in square brackets. Several packages without options can share one line. Most orders work; load `hyperref` late and `cleveref` after it.',
    code: tex`\usepackage{amsmath}
\usepackage{graphicx,booktabs}`, words: 'import add library include extension', see: ['package-order', 'error-option-clash', 'error-file-not-found'] },
  { id: 'package-order', title: 'The order of packages', place: 'preamble',
    text: 'A sound order is: fonts and language, layout, maths, figures and tables, citations, then `hyperref`, then `cleveref` last. Packages that come after `hyperref` on purpose are `cleveref`, `glossaries`, `bookmark` and `algorithm`.',
    code: tex`\usepackage[T1]{fontenc}
\usepackage[english]{babel}
\usepackage{geometry}
\usepackage{amsmath}
\usepackage{graphicx}
\usepackage{booktabs}
\usepackage{csquotes}
\usepackage{biblatex}
\usepackage{hyperref}
\usepackage{cleveref}`, words: 'load order sequence conflict clash hyperref last', see: ['use-package', 'pkg-hyperref', 'pkg-cleveref'] },
  { id: 'title-block', title: 'Title, author and date', names: tex`\title \author \date \maketitle`, 
    text: 'Set the details first, then print them with `\\maketitle`. Leave `\\date` out for today, or make it empty for no date. The three settings may also stand in the preamble.',
    code: tex`\title{A Study of Something}
\author{First Author \and Second Author}
\date{\today}
\maketitle`, words: 'heading name front page today thanks', see: ['title-page', 'author-affiliations', 'abstract'] },
  { id: 'title-page', title: 'Your own title page', names: 'titlepage', 
    text: 'The `titlepage` environment gives one empty page to arrange as you like. `\\vfill` spreads the content over the height.',
    code: tex`\begin{titlepage}
  \centering
  \vspace*{3cm}
  {\Huge\bfseries Thesis Title\par}
  \vspace{1.5cm}
  {\Large Your Name\par}
  \vfill
  University of Somewhere\par
  \today
\end{titlepage}`, words: 'cover front page thesis custom', see: ['title-block', 'vertical-space'] },
  { id: 'author-affiliations', title: 'Authors with affiliations', names: tex`\affil`, needs: ['authblk'],
    text: 'The `authblk` package links authors to their institutions with numbers. Journal classes usually have their own commands for this, so use those instead there.',
    code: tex`\title{A Joint Paper}
\author[1]{First Author}
\author[1,2]{Second Author}
\affil[1]{Department of Physics, First University}
\affil[2]{Second Institute}
\maketitle`, words: 'institution university department address multiple authors', see: ['title-block'] },
  { id: 'abstract', title: 'Abstract', names: 'abstract', classes: ['article', 'report', 'scrartcl', 'scrreprt', 'memoir'],
    text: 'Put it straight after `\\maketitle`. The `book` class has no abstract; use an unnumbered chapter there.',
    code: tex`\begin{abstract}
  Summarise the question, the method and the main result.
\end{abstract}`, words: 'summary keywords', see: ['title-block', 'unnumbered-section'] },
  { id: 'sections', title: 'Sections', names: tex`\section \subsection \subsubsection \paragraph`,
    text: 'Headings are numbered for you and appear in the table of contents. Do not skip levels, and do not type numbers yourself.',
    code: tex`\section{Method}
\subsection{Participants}
\subsubsection{Recruitment}
\paragraph{Ethics.} All participants gave consent.`, words: 'heading headline title level subsection chapter numbering', see: ['chapters', 'unnumbered-section', 'short-heading', 'number-depth', 'heading-style'] },
  { id: 'chapters', title: 'Chapters and parts', names: tex`\chapter \part`, classes: withChapters,
    text: 'Chapters exist in `report`, `book` and similar classes, but not in `article`. A chapter starts on a new page.',
    code: tex`\part{Background}
\chapter{Introduction}
\label{ch:introduction}
Text of the chapter.`, words: 'heading thesis book', see: ['sections', 'include-files', 'front-matter'] },
  { id: 'unnumbered-section', title: 'A heading without a number', names: tex`\section* \addcontentsline`,
    text: 'A star removes the number and leaves the heading out of the table of contents. `\\addcontentsline` puts it back there.',
    code: tex`\section*{Acknowledgements}
\addcontentsline{toc}{section}{Acknowledgements}
Thanks to everyone who helped.`, words: 'star no number acknowledgements preface remove numbering', see: ['sections', 'number-depth'] },
  { id: 'short-heading', title: 'A shorter heading for the contents', names: tex`\section[]{}`,
    text: 'Text in square brackets is used in the table of contents and in running headers instead of the full heading.',
    code: tex`\section[Short title]{A much longer title that would not fit well in the table of contents}`, words: 'long title optional header running', see: ['sections', 'table-of-contents'] },
  { id: 'number-depth', title: 'How deep numbering goes', names: 'secnumdepth tocdepth', place: 'preamble',
    text: '`secnumdepth` is the deepest level that gets a number and `tocdepth` is the deepest one listed in the contents. Sections are level 1, subsections 2, subsubsections 3 and paragraphs 4.',
    code: tex`\setcounter{secnumdepth}{3}
\setcounter{tocdepth}{2}`, words: 'level subsubsection numbering contents', see: ['table-of-contents', 'counters'] },
  { id: 'table-of-contents', title: 'Table of contents', names: tex`\tableofcontents`,
    text: 'Lists the numbered headings. It is written during one pass and read in the next, so a new heading shows after the second pass.',
    code: tex`\tableofcontents`, words: 'toc index overview list of sections', see: ['list-of-figures', 'number-depth', 'short-heading'] },
  { id: 'list-of-figures', title: 'Lists of figures and tables', names: tex`\listoffigures \listoftables`,
    text: 'Collects the captions. Give a long caption a short form in square brackets, as in `\\caption[Short]{Long text}`, to keep the list tidy.',
    code: tex`\listoffigures
\listoftables`, words: 'lof lot overview', see: ['table-of-contents', 'caption'] },
  { id: 'appendix', title: 'Appendix', names: tex`\appendix`,
    text: 'After `\\appendix`, sections (or chapters, in classes that have them) are lettered A, B, C. Write it once, before the first appendix.',
    code: tex`\appendix
\section{Questionnaire}
\label{app:questionnaire}
The full text of the questionnaire.`, words: 'appendices supplementary annex attachment', see: ['appendix-package', 'include-files'] },
  { id: 'appendix-package', title: 'Appendices with a heading', names: 'appendices', needs: ['appendix'],
    text: 'The `appendix` package can add the word “Appendices” to the page and to the table of contents.',
    code: tex`\begin{appendices}
  \section{Extra results}
  More detail than the main text needs.
\end{appendices}`, words: 'appendix title toc', see: ['appendix'] },
  { id: 'comments', title: 'Comments in the source', names: '%', needs: ['comment'],
    text: 'Everything after `%` on a line is ignored. The `comment` package hides whole blocks. Write `\\%` for a percent sign.',
    code: tex`Visible text. % A note to yourself
\begin{comment}
None of this is printed.
\end{comment}`, words: 'hide disable note ignore percent block', see: ['special-characters', 'todo-notes'] },
  { id: 'new-command', title: 'Your own command', names: tex`\newcommand \renewcommand`, place: 'preamble',
    text: 'Give a name to anything you write often, so you can change it in one place. The number in brackets is how many arguments it takes; `#1` is the first. `\\renewcommand` changes a command that already exists.',
    code: tex`\newcommand{\key}[1]{\textbf{#1}}
\newcommand{\RR}{\mathbb{R}}`, needs: ['amssymb'], words: 'macro define shortcut custom function argument', see: ['command-optional-argument', 'new-environment', 'pkg-xspace', 'error-already-defined'] },
  { id: 'command-optional-argument', title: 'A command with an optional argument', names: tex`\newcommand \NewDocumentCommand`, place: 'preamble',
    text: 'With `\\newcommand` the second bracket is the default for the first argument. `\\NewDocumentCommand` is the modern form: `m` is a required argument and `O{...}` an optional one with a default.',
    code: tex`\newcommand{\norm}[2][2]{\lVert #2 \rVert_{#1}}
\NewDocumentCommand{\important}{O{Note} m}{\textbf{#1:} #2}`, needs: ['amsmath'], words: 'macro default parameter xparse', see: ['new-command'] },
  { id: 'new-environment', title: 'Your own environment', names: tex`\newenvironment`, place: 'preamble',
    text: 'The first part runs at `\\begin` and the second at `\\end`.',
    code: tex`\newenvironment{aside}
  {\begin{quote}\small\itshape}
  {\end{quote}}`, words: 'custom define block macro', see: ['new-command', 'coloured-box'] },
  { id: 'counters', title: 'Counters', names: tex`\newcounter \setcounter \stepcounter \arabic`,
    text: 'LaTeX numbers things with counters such as `page`, `section`, `figure` and `equation`. `\\the` followed by the name prints one. You can set them or make your own.',
    code: tex`\newcounter{remarks}
\stepcounter{remarks}
Remark \arabic{remarks} is on page \thepage.
\setcounter{figure}{0}`, words: 'number count reset roman alph increment', see: ['page-numbers', 'number-within'] },
  { id: 'number-within', title: 'Number figures and equations by section', names: tex`\numberwithin \counterwithin`, place: 'preamble', needs: ['amsmath'],
    text: 'Numbers then look like 2.1 and start again in each section. `\\counterwithin` needs no package; `\\numberwithin` comes from `amsmath`.',
    code: tex`\numberwithin{equation}{section}
\counterwithin{figure}{section}`, words: 'reset chapter restart numbering 1.1', see: ['counters'] },
  { id: 'letter', title: 'Letter', names: 'letter', place: 'whole file',
    text: 'The `letter` class arranges addresses, an opening and a closing.',
    code: tex`\documentclass{letter}
\signature{Your Name}
\address{Street 1 \\ 00100 City}

\begin{document}
\begin{letter}{Recipient \\ Their Street 2 \\ 00200 Town}
\opening{Dear reader,}
Thank you for your message.
\closing{Yours sincerely,}
\end{letter}
\end{document}`, words: 'mail correspondence cover letter', see: ['document-classes'] },
  { id: 'cv', title: 'Curriculum vitae', names: tex`tabularx \section*`, place: 'whole file',
    text: 'A plain CV needs only a table with the years on the left. The `moderncv` class has ready designs, but it also needs icons from `texlive-fonts-extra` on Ubuntu.',
    code: tex`\documentclass[11pt,a4paper]{article}
\usepackage[margin=2.5cm]{geometry}
\usepackage{tabularx}
\pagestyle{empty}
\setlength{\parindent}{0pt}

\begin{document}
{\LARGE\bfseries Your Name}\par
you@example.org

\section*{Education}
\begin{tabularx}{\textwidth}{@{}p{2.5cm}X@{}}
  2020--2023 & BSc in Physics, University of Somewhere \\
\end{tabularx}

\section*{Work}
\begin{tabularx}{\textwidth}{@{}p{2.5cm}X@{}}
  2023-- & Research assistant, Some Institute \\
\end{tabularx}
\end{document}`, words: 'cv resume job application vita moderncv', see: ['document-classes', 'letter'] },
] }

export const formatting: Topic = { id: 'formatting', title: 'Text formatting', entries: [
  { id: 'bold', title: 'Bold text', names: tex`\textbf \bfseries`, text: '`\\textbf` sets its argument in bold. `\\bfseries` switches to bold until the end of the group.', code: tex`\textbf{important}`, words: 'strong heavy thick weight', see: ['italic', 'emphasis', 'bold-maths'] },
  { id: 'italic', title: 'Italic text', names: tex`\textit \itshape`, text: 'Use `\\textit` when the text must be italic, such as a ship’s name. For stress, `\\emph` is the better choice.', code: tex`\textit{Homo sapiens}`, words: 'italics cursive slanted', see: ['emphasis', 'bold'] },
  { id: 'emphasis', title: 'Emphasis', names: tex`\emph`, text: 'Prints italics in upright text and upright letters inside italics, so the word always stands out.', code: tex`This is \emph{not} the same.`, words: 'stress italic highlight', see: ['italic', 'bold'] },
  { id: 'underline', title: 'Underline', names: tex`\underline \uline`, needs: ['ulem'], text: '`\\underline` needs no package but cannot break across lines. `\\uline` from `ulem` can. Load `ulem` with the `normalem` option, or it turns emphasis into underlining.', code: tex`\uline{This underlined text may run over the end of a line.}`, words: 'underscore line below', see: ['strikethrough', 'emphasis'] },
  { id: 'strikethrough', title: 'Strike through', names: tex`\sout`, needs: ['ulem'], text: 'Draws a line through text.', code: tex`\sout{wrong} right`, words: 'crossed out delete strikeout line through', see: ['underline', 'track-changes', 'cancel-terms'] },
  { id: 'monospace', title: 'Typewriter text', names: tex`\texttt \ttfamily`, text: 'For file names, code words and addresses. Special characters still need a backslash; `\\verb` avoids that.', code: tex`Open \texttt{main\_file.txt}.`, words: 'monospace code fixed width teletype courier', see: ['inline-code', 'special-characters'] },
  { id: 'small-caps', title: 'Small capitals', names: tex`\textsc \scshape`, text: 'Lower-case letters become small capitals.', code: tex`\textsc{Nato} and \textsc{Unesco}`, words: 'smallcaps uppercase', see: ['uppercase'] },
  { id: 'uppercase', title: 'Change to capitals', names: tex`\MakeUppercase \MakeLowercase`, text: 'Changes the case of its argument.', code: tex`\MakeUppercase{all capitals}`, words: 'upper lower case caps', see: ['small-caps'] },
  { id: 'sans-serif', title: 'Sans-serif text', names: tex`\textsf \sffamily`, text: 'Switches to the document’s sans-serif font.', code: tex`\textsf{A label without serifs}`, words: 'font family arial helvetica', see: ['document-font'] },
  { id: 'superscript', title: 'Superscript and subscript in text', names: tex`\textsuperscript \textsubscript`, text: 'For text such as ordinals. Inside maths use `^` and `_`.', code: tex`the 21\textsuperscript{st} century, H\textsubscript{2}O`, words: 'raised lowered index exponent ordinal power', see: ['powers-and-indices', 'chemistry'] },
  { id: 'font-size', title: 'Text size', names: tex`\tiny \scriptsize \footnotesize \small \normalsize \large \Large \LARGE \huge \Huge`, text: 'These commands change the size until the end of the group, so put braces around them. From small to big: `\\tiny`, `\\scriptsize`, `\\footnotesize`, `\\small`, `\\normalsize`, `\\large`, `\\Large`, `\\LARGE`, `\\huge`, `\\Huge`.', code: tex`{\small Smaller text.} Normal text. {\Large Larger text.}`, words: 'bigger smaller font scale big', see: ['font-size-document', 'font-size-exact'] },
  { id: 'font-size-document', title: 'Text size of the whole document', names: '10pt 11pt 12pt', place: 'whole file', text: 'Standard classes take `10pt`, `11pt` or `12pt`. For other sizes, the `extarticle` and `extreport` classes also take `8pt`, `9pt`, `14pt`, `17pt` and `20pt`.', code: tex`\documentclass[14pt]{extarticle}

\begin{document}
Text at 14 points.
\end{document}`, words: 'font bigger class option', see: ['class-options', 'font-size'] },
  { id: 'font-size-exact', title: 'An exact text size', names: tex`\fontsize \selectfont`, text: 'The first number is the size and the second the distance between lines. Use a font that scales, such as Latin Modern from `lmodern`.', needs: ['fontenc', 'lmodern'], code: tex`{\fontsize{15pt}{18pt}\selectfont Text at exactly 15 points.\par}`, words: 'custom points pt scale', see: ['font-size'] },
  { id: 'colour-text', title: 'Coloured text', names: tex`\textcolor \color \definecolor`, needs: ['xcolor'], text: '`\\textcolor` colours its argument. Define your own colours by hex code. Check that the text can still be read when printed in grey.', code: tex`\definecolor{pine}{HTML}{2C6E49}
\textcolor{pine}{Green text} and \textcolor{red!70!black}{dark red text}`, words: 'color red blue green hex rgb', see: ['highlight', 'coloured-box', 'table-colour'] },
  { id: 'highlight', title: 'Highlighted text', names: tex`\hl \colorbox`, needs: ['xcolor', 'soul'], text: '`\\hl` marks text in yellow and can break across lines. `\\colorbox` is for one word or number.', code: tex`\hl{Check this claim} and \colorbox{yellow}{42}`, words: 'marker yellow background mark', see: ['colour-text', 'todo-notes'] },
  { id: 'line-break', title: 'Line break', names: tex`\\ \newline`, text: '`\\\\` ends a line without starting a paragraph. Use it in addresses, poems and tables, not to separate paragraphs. A length in brackets adds space.', code: tex`First line \\
Second line \\[4pt]
Third line, a little lower`, words: 'new line newline return enter', see: ['paragraphs', 'error-no-line-to-end'] },
  { id: 'paragraphs', title: 'Paragraphs', names: tex`\par \noindent`, text: 'An empty line starts a new paragraph. `\\noindent` removes the indent of one paragraph.', code: tex`This is the first paragraph.

\noindent This one has no indent.`, words: 'indent blank line new paragraph', see: ['paragraph-spacing', 'line-break'] },
  { id: 'paragraph-spacing', title: 'Space between paragraphs instead of an indent', names: tex`\parskip \parindent`, place: 'preamble', needs: ['parskip'], text: 'The `parskip` package does this without upsetting lists and headings, which setting the lengths by hand tends to do.', code: tex`\usepackage{parskip}`, words: 'indentation remove gap parindent', see: ['paragraphs', 'line-spacing'] },
  { id: 'alignment', title: 'Centre, left and right', names: tex`center flushleft flushright \centering`, text: 'Environments align a block. Inside figures and tables use `\\centering`, which adds no extra space.', code: tex`\begin{center}
  Centred text
\end{center}
\begin{flushright}
  Text on the right
\end{flushright}`, words: 'align middle justify ragged centering centre', see: ['figure', 'better-ragged'] },
  { id: 'better-ragged', title: 'Uneven right edge', names: tex`\RaggedRight`, needs: ['ragged2e'], text: 'Text that is not stretched to the right edge suits narrow columns. `\\RaggedRight` still hyphenates, unlike the built-in `\\raggedright`.', code: tex`{\RaggedRight A narrow column reads better when the spaces between words are even.\par}`, words: 'left aligned justify unjustified', see: ['alignment', 'columns'] },
  { id: 'boxes', title: 'Frames and boxes', names: tex`\fbox \parbox minipage`, text: '`\\fbox` draws a frame. `minipage` makes a block of a given width that can stand beside another.', code: tex`\fbox{Framed words}

\noindent
\begin{minipage}{0.45\textwidth}
  The left half.
\end{minipage}\hfill
\begin{minipage}{0.45\textwidth}
  The right half.
\end{minipage}`, words: 'border frame side by side box column', see: ['coloured-box', 'figures-side-by-side'] },
  { id: 'coloured-box', title: 'Coloured box with a title', names: 'tcolorbox', needs: ['tcolorbox'], text: 'Good for notes, definitions and summaries. It has many options for colours, corners and breaking across pages.', code: tex`\begin{tcolorbox}[colback=green!4, colframe=green!35!black, title=Key point]
  One idea the reader should remember.
\end{tcolorbox}`, words: 'callout frame note info box', see: ['boxes', 'new-environment'] },
  { id: 'drop-capital', title: 'Large first letter', names: tex`\lettrine`, needs: ['lettrine'], text: 'Starts a chapter with a letter two lines high.', code: tex`\lettrine{O}{nce} upon a time a paragraph began with a large letter that reached down over two whole lines of the text beside it.`, words: 'dropcap initial', see: ['small-caps'] },
  { id: 'fixed-width-text', title: 'Text beside a fixed label', names: tex`\makebox \hspace`, text: '`\\makebox` gives text a fixed width, which lines things up without a table.', code: tex`\makebox[3cm][l]{Name:} Ada Lovelace \\
\makebox[3cm][l]{Born:} 1815`, words: 'align width form tab', see: ['description-list', 'table'] },
] }

export const lists: Topic = { id: 'lists', title: 'Lists', entries: [
  { id: 'bullet-list', title: 'Bullet list', names: tex`itemize \item`, text: 'Each `\\item` starts a point. Lists can be nested up to four levels.', code: tex`\begin{itemize}
  \item First point
  \item Second point
    \begin{itemize}
      \item A detail
    \end{itemize}
\end{itemize}`, words: 'unordered points dots itemise', see: ['numbered-list', 'list-spacing', 'list-labels'] },
  { id: 'numbered-list', title: 'Numbered list', names: 'enumerate', text: 'Numbers the items for you. Put a `\\label` after an `\\item` to refer to it.', code: tex`\begin{enumerate}
  \item Measure.
  \item Compute.\label{step:compute}
  \item Repeat step~\ref{step:compute}.
\end{enumerate}`, words: 'ordered numbers steps', see: ['bullet-list', 'list-labels', 'list-resume'] },
  { id: 'description-list', title: 'List of terms', names: 'description', text: 'Each item starts with a term in bold.', code: tex`\begin{description}
  \item[Precision] How close repeated results are.
  \item[Accuracy] How close they are to the truth.
\end{description}`, words: 'definition glossary dictionary', see: ['bullet-list', 'glossary'] },
  { id: 'list-labels', title: 'Change the numbers or bullets', names: 'label=', needs: ['enumitem'], text: 'With `enumitem`, `\\alph*`, `\\Alph*`, `\\roman*`, `\\Roman*` and `\\arabic*` stand for the counter.', code: tex`\begin{enumerate}[label=(\alph*)]
  \item First case
  \item Second case
\end{enumerate}
\begin{itemize}[label=--]
  \item A dash instead of a dot
\end{itemize}`, words: 'letters roman abc style symbol custom', see: ['numbered-list', 'pkg-enumitem'] },
  { id: 'list-spacing', title: 'Tighter lists', names: 'nosep leftmargin', needs: ['enumitem'], text: '`nosep` removes the space around and between items. `leftmargin=*` lines the labels up with the text.', code: tex`\begin{itemize}[nosep, leftmargin=*]
  \item One
  \item Two
\end{itemize}`, words: 'compact space gap margin indent', see: ['list-labels'] },
  { id: 'list-resume', title: 'Continue the numbering', names: 'resume', needs: ['enumitem'], text: 'Lets text interrupt a numbered list.', code: tex`\begin{enumerate}
  \item First
\end{enumerate}
Some text in between.
\begin{enumerate}[resume]
  \item Second
\end{enumerate}`, words: 'start number carry on interrupted', see: ['numbered-list', 'list-start'] },
  { id: 'list-start', title: 'Start from another number', names: 'start=', needs: ['enumitem'], text: 'Sets the first number of a list.', code: tex`\begin{enumerate}[start=5]
  \item This is number five.
\end{enumerate}`, words: 'begin at offset', see: ['list-resume'] },
  { id: 'inline-list', title: 'List inside a sentence', names: 'enumerate*', needs: ['enumitem'], text: 'Load `enumitem` with the `inline` option for lists that run on in the text.', place: 'whole file', code: tex`\documentclass{article}
\usepackage[inline]{enumitem}

\begin{document}
The steps are
\begin{enumerate*}[label=(\roman*)]
  \item collect,
  \item clean, and
  \item analyse.
\end{enumerate*}
\end{document}`, words: 'in-line paragraph run-in', see: ['list-labels'] },
  { id: 'checklist', title: 'Checklist', names: tex`\square \checkmark`, needs: ['amssymb'], text: 'An item can have its own label in square brackets.', code: tex`\begin{itemize}
  \item[$\square$] Not done
  \item[$\checkmark$] Done
\end{itemize}`, words: 'todo tick box check', see: ['bullet-list', 'todo-notes'] },
] }

export const layout: Topic = { id: 'layout', title: 'Page layout', entries: [
  { id: 'page-margins', title: 'Page margins', names: 'geometry margin=', place: 'preamble', text: 'The `geometry` package sets margins and paper. Give one `margin`, or set `left`, `right`, `top` and `bottom` apart.', code: tex`\usepackage[a4paper, margin=2.5cm]{geometry}`, words: 'border edge width paper size a4', see: ['change-margins', 'pkg-geometry'] },
  { id: 'change-margins', title: 'Other margins for some pages', names: tex`\newgeometry \restoregeometry`, needs: ['geometry'], text: 'Both commands start a new page.', code: tex`\newgeometry{margin=1.5cm}
A page with narrow margins.
\restoregeometry`, words: 'temporary wide page', see: ['page-margins', 'landscape-page'] },
  { id: 'line-spacing', title: 'Line spacing', names: tex`\onehalfspacing \doublespacing \setstretch`, place: 'preamble', needs: ['setspace'], text: '`setspace` changes the spacing of the text but keeps footnotes and captions tight. For part of a document, use the `spacing` environment.', code: tex`\onehalfspacing`, words: 'double one and a half 1.5 leading distance between lines', see: ['paragraph-spacing', 'pkg-setspace'] },
  { id: 'headers-footers', title: 'Headers and footers', names: tex`fancyhdr \pagestyle \fancyhead \fancyfoot`, place: 'preamble', needs: ['fancyhdr'], text: '`L`, `C` and `R` stand for left, centre and right. In two-sided documents add `O` for odd and `E` for even pages. `\\leftmark` holds the current section or chapter.', code: tex`\pagestyle{fancy}
\fancyhf{}
\fancyhead[L]{\leftmark}
\fancyhead[R]{Your Name}
\fancyfoot[C]{\thepage}
\setlength{\headheight}{14pt}`, words: 'running head foot page top bottom', see: ['page-numbers', 'warning-headheight'] },
  { id: 'page-numbers', title: 'Page numbers', names: tex`\pagenumbering \pagestyle \thispagestyle`, text: '`\\pagenumbering` sets the style and starts again from one. `\\thispagestyle{empty}` hides the number on one page.', code: tex`\pagenumbering{roman}
Front pages: i, ii, iii.
\thispagestyle{empty}
\clearpage
\pagenumbering{arabic}
Main text: 1, 2, 3.`, words: 'roman arabic remove hide numbering first page', see: ['last-page', 'headers-footers', 'front-matter'] },
  { id: 'last-page', title: '“Page 3 of 10”', names: tex`\pageref{LastPage}`, needs: ['lastpage'], text: 'The `lastpage` package labels the last page. Put this in a footer to show it everywhere.', code: tex`Page \thepage\ of \pageref{LastPage}`, words: 'total number of pages count', see: ['page-numbers', 'headers-footers'] },
  { id: 'page-break', title: 'Page break', names: tex`\newpage \clearpage \cleardoublepage`, text: '`\\newpage` ends the page. `\\clearpage` first prints all waiting figures and tables. `\\cleardoublepage` goes on at the next right-hand page in two-sided documents.', code: tex`End of this part.
\clearpage
A new page.`, words: 'new page force split', see: ['keep-together', 'floats-stay'] },
  { id: 'keep-together', title: 'Keep lines on one page', names: tex`\needspace \enlargethispage`, needs: ['needspace'], text: '`\\needspace` starts a new page if less than the given height is left. `\\enlargethispage{\\baselineskip}` squeezes one more line onto a page.', code: tex`\needspace{4\baselineskip}
A short block that should not be split.`, words: 'widow orphan split avoid break together samepage', see: ['page-break', 'widows'] },
  { id: 'widows', title: 'Avoid single lines at a page edge', names: tex`\widowpenalty \clubpenalty`, place: 'preamble', text: 'High penalties keep TeX from leaving one line of a paragraph alone at the top or bottom of a page.', code: tex`\widowpenalty=10000
\clubpenalty=10000`, words: 'widow orphan lonely line', see: ['keep-together'] },
  { id: 'columns', title: 'Several columns', names: 'multicols', needs: ['multicol'], text: 'Switches to columns on part of a page and balances them. Figures that float do not work inside; use `[H]` from the `float` package.', code: tex`\begin{multicols}{2}
  The text fills the first column and then goes on in the second, and both end at the same height.
\end{multicols}`, words: 'two column newspaper three', see: ['two-column-document', 'wide-figure'] },
  { id: 'two-column-document', title: 'A document in two columns', names: 'twocolumn', place: 'whole file', text: 'The class option sets everything in two columns. `figure*` and `table*` then span both.', code: tex`\documentclass[twocolumn]{article}

\begin{document}
Text in two columns.
\end{document}`, words: 'columns paper', see: ['columns', 'wide-figure'] },
  { id: 'landscape-page', title: 'A page on its side', names: 'landscape', needs: ['pdflscape'], text: 'Turns whole pages, also in the PDF viewer. For one wide table or figure, see `sidewaystable`.', code: tex`\begin{landscape}
  A wide page.
\end{landscape}`, words: 'rotate horizontal orientation sideways', see: ['rotated-table', 'change-margins'] },
  { id: 'vertical-space', title: 'Vertical space', names: tex`\vspace \vfill \bigskip \medskip \smallskip`, text: 'Space at the very top of a page is dropped unless you add a star: `\\vspace*`. `\\vfill` takes all the space that is left.', code: tex`Above.

\vspace{1cm}
Below.

\bigskip
A little further below.`, words: 'gap blank height skip', see: ['horizontal-space', 'lengths'] },
  { id: 'horizontal-space', title: 'Horizontal space', names: tex`\hspace \hfill \quad \qquad`, text: '`\\quad` is as wide as the text size. `\\hfill` pushes what follows to the right edge.', code: tex`Left\hspace{2cm}2 cm later\quad a bit later\hfill right edge`, words: 'gap blank width tab', see: ['vertical-space', 'maths-spacing'] },
  { id: 'lengths', title: 'Lengths and units', names: tex`\setlength \textwidth \linewidth \baselineskip`, text: 'Units are `pt`, `mm`, `cm`, `in`, `em` (about the width of an M) and `ex` (about the height of an x). `\\textwidth` is the width of the text, and `\\linewidth` that of the current column or box.', code: tex`\noindent\rule{0.5\textwidth}{0.4pt}

\setlength{\parindent}{1.5em}
Paragraphs are now indented by 1.5 em.`, words: 'units cm mm inch em width size', see: ['horizontal-space', 'horizontal-line'] },
  { id: 'horizontal-line', title: 'Horizontal line', names: tex`\rule \hrulefill`, text: 'The two arguments are width and thickness.', code: tex`\noindent\rule{\textwidth}{0.4pt}

Name: \hrulefill`, words: 'rule separator divider hr', see: ['lengths', 'table'] },
  { id: 'heading-style', title: 'Change how headings look', names: tex`\titleformat \titlespacing`, place: 'preamble', needs: ['titlesec'], text: 'Give the style, the number, the gap and code for the title. Do not combine `titlesec` with KOMA-Script classes, which have their own commands for this.', code: tex`\titleformat{\section}{\Large\bfseries}{\thesection}{0.75em}{}
\titlespacing*{\section}{0pt}{2ex plus 1ex}{1ex}`, words: 'section title font size style customise', see: ['sections', 'pkg-titlesec'] },
  { id: 'document-font', title: 'Font of the document', names: 'tgtermes tgpagella', place: 'preamble', text: 'With pdfLaTeX a font comes as a package. `lmodern` is an improved version of the usual font, `tgtermes` resembles Times and `tgpagella` Palatino. Load `fontenc` with `T1` so accented words can be searched and hyphenated.', code: tex`\usepackage[T1]{fontenc}
\usepackage{tgpagella}`, words: 'typeface times palatino family change', see: ['system-fonts', 'sans-document', 'maths-fonts-text'] },
  { id: 'sans-document', title: 'A sans-serif document', names: tex`\familydefault`, place: 'preamble', text: 'Makes the sans-serif family the default. Maths keeps its own font.', code: tex`\usepackage[T1]{fontenc}
\usepackage[scaled]{helvet}
\renewcommand{\familydefault}{\sfdefault}`, words: 'arial helvetica font', see: ['document-font'] },
  { id: 'system-fonts', title: 'Fonts from your computer', names: tex`fontspec \setmainfont`, place: 'whole file', engine: 'xelatex', text: 'XeLaTeX and LuaLaTeX can use any installed font by name. Choose one of them as the compiler in Settings. Do not load `inputenc` or `fontenc` then.', code: tex`\documentclass{article}
\usepackage{fontspec}
\setmainfont{TeX Gyre Termes}

\begin{document}
Text in a font installed on this computer.
\end{document}`, words: 'opentype truetype ttf otf custom font xelatex lualatex', see: ['document-font', 'unicode-maths'] },
  { id: 'watermark', title: 'Watermark', names: tex`\SetWatermarkText`, place: 'preamble', text: 'Prints a word across every page.', needs: ['draftwatermark'], code: tex`\SetWatermarkText{Draft}
\SetWatermarkScale{1}`, words: 'draft confidential background', see: ['line-numbers'] },
  { id: 'line-numbers', title: 'Line numbers in the margin', names: tex`\linenumbers`, needs: ['lineno'], text: 'Reviewers often ask for them. `\\nolinenumbers` switches them off again.', code: tex`\linenumbers
Every line of this paragraph has a number in the margin.
\nolinenumbers`, words: 'review manuscript numbering lineno', see: ['todo-notes'] },
  { id: 'todo-notes', title: 'Notes to yourself', names: tex`\todo`, needs: ['todonotes'], text: 'Puts a note in the margin, or in the text with `inline`. The package option `disable` hides them all for the final version.', code: tex`This needs a source.\todo{Find a reference}
\todo[inline]{Rewrite this section}`, words: 'reminder margin comment annotation missing', see: ['comments', 'highlight', 'margin-note'] },
  { id: 'track-changes', title: 'Show changes', names: tex`\added \deleted \replaced`, needs: ['changes'], text: 'Marks edits for co-authors or reviewers. Load the package with the `final` option to print the text without marks.', code: tex`\added{New words}, \deleted{old words} and \replaced{better}{worse} ones.`, words: 'revision review diff edit tracked', see: ['strikethrough', 'todo-notes'] },
] }

export const characters: Topic = { id: 'characters', title: 'Special characters and spacing', entries: [
  { id: 'special-characters', title: 'Characters with a special meaning', names: tex`\% \& \$ \# \_ \{ \}`, text: 'These ten characters are part of the language: `# $ % & _ { } ~ ^ \\`. For most of them a backslash in front prints the character. The last three have commands of their own.', code: tex`50\% \& \$10, item \#1, file\_name, \{braces\},
\textasciitilde, \textasciicircum, \textbackslash`, words: 'escape percent ampersand dollar hash underscore brace tilde caret backslash and sign reserved', see: ['error-misplaced-alignment', 'error-missing-dollar', 'inline-code'] },
  { id: 'dashes', title: 'Hyphens and dashes', names: '- -- ---', text: 'One hyphen joins words, two make an en dash for ranges, and three make an em dash. A minus sign belongs in maths.', code: tex`well-known, pages 12--15, a pause --- like this, $-5$`, words: 'en dash em dash minus hyphen range long', see: ['hyphenation', 'special-characters'] },
  { id: 'fixed-space', title: 'A space that does not break', names: '~', text: 'A tilde keeps two words on one line. Use it before references and between initials.', code: tex`Figure~\ref{fig:setup}, Dr.~Smith, page~5`, words: 'non-breaking nonbreaking nbsp tie tilde', see: ['thin-space', 'references'] },
  { id: 'thin-space', title: 'Thin space', names: tex`\,`, text: 'Useful between initials and in abbreviations. For numbers with units, `siunitx` does it for you.', code: tex`e.\,g.\ this one, 25\,kg`, words: 'small narrow abbreviation', see: ['quantities', 'maths-spacing', 'fixed-space'] },
  { id: 'space-after-command', title: 'A space after a command', names: tex`{} \LaTeX`, text: 'TeX swallows the spaces after a command name. End the command with `{}` or `\\ ` to keep them.', code: tex`\LaTeX{} is a system, and \TeX\ is its engine.`, words: 'missing space swallowed gobble logo', see: ['pkg-xspace', 'new-command'] },
  { id: 'sentence-space', title: 'Space after a full stop', names: tex`\frenchspacing \@`, text: 'TeX makes the space after a sentence a little wider. Write `.\\ ` after an abbreviation, and `\\@.` when a sentence ends in a capital. `\\frenchspacing` makes all spaces equal.', code: tex`Smith et al.\ (2020) worked at NASA\@. The next sentence.`, words: 'period abbreviation et al dot wide', see: ['fixed-space'] },
  { id: 'accents-text', title: 'Accented letters', names: tex`\'e \"a \~n \c{c} \aa`, text: 'Type accented letters directly; files are read as UTF-8. The commands are for keyboards without them, and for old BibTeX files.', needs: ['fontenc'], code: tex`é ä ñ ç å ø æ ß š, or \'e \"a \~n \c{c} \aa{} \o{} \ae{} \ss{} \v{s}`, words: 'ä ö å é ü ñ ß umlaut diacritic acute grave cedilla scandinavian unicode utf-8 utf8 foreign letters', see: ['babel', 'error-unicode'] },
  { id: 'ellipsis', title: 'Three dots', names: tex`\dots \ldots`, text: 'Spaces the dots properly, in text and in maths.', code: tex`and so on \dots`, words: 'ellipsis etc', see: ['maths-dots'] },
  { id: 'hyphenation', title: 'Hyphenation', names: tex`\- \hyphenation`, text: '`\\-` marks a place where a word may be divided. `\\hyphenation` teaches TeX a word for the whole document. `\\mbox` keeps a word whole.', code: tex`\hyphenation{data-base white-space}
electro\-encephalo\-graphy, and \mbox{undivided}`, words: 'break word split divide syllable', see: ['warning-overfull', 'babel', 'pkg-microtype'] },
  { id: 'currency', title: 'Euro and other currencies', names: tex`\texteuro \pounds \$`, text: 'The euro, pound and yen signs are built in.', code: tex`\texteuro 20, \pounds 15, \$10, \textyen 500`, words: 'money euro dollar pound yen cent sign', see: ['special-characters', 'quantities'] },
  { id: 'text-signs', title: 'Copyright, degrees and other signs', names: tex`\copyright \textdegree \textregistered \S \P`, text: 'These work in ordinary text without a package.', code: tex`\copyright{} 2025, \textregistered, \texttrademark, 20\,\textdegree C, \S\,4, \P, \dag, \ddag, \textbullet, \textmu m`, words: 'trademark section paragraph dagger bullet micro celsius angle', see: ['quantities', 'symbols-in-text'] },
  { id: 'symbols-in-text', title: 'Ticks, crosses and arrows', names: tex`\ding`, needs: ['pifont'], text: 'The numbers come from the Zapf Dingbats font. 51 is a tick, 55 a cross and 43 a hand.', code: tex`\ding{51} yes, \ding{55} no, \ding{43} see here`, words: 'checkmark tick cross dingbats icon hand', see: ['text-signs', 'checklist'] },
  { id: 'phonetic', title: 'Phonetic alphabet', names: tex`\textipa`, needs: ['tipa'], text: 'Prints the International Phonetic Alphabet from plain letters: `@` is a schwa and `"` marks stress.', code: tex`\textipa{["fIS]} and \textipa{[@"baUt]}`, words: 'ipa pronunciation linguistics' },
] }

export const language: Topic = { id: 'language', title: 'Quotes, footnotes and languages', entries: [
  { id: 'quotation-marks', title: 'Quotation marks', names: tex`\enquote`, needs: ['csquotes'], text: '`\\enquote` prints the right marks for the document’s language and changes them inside another quotation. Without the package, type two backticks to open and two apostrophes to close; the `"` key gives the wrong opening mark.', code: tex`\enquote{She said \enquote{no}.}`, words: 'quotes inverted commas speech double single quote marks', see: ['block-quote', 'babel'] },
  { id: 'block-quote', title: 'Long quotation', names: 'quote quotation', text: '`quote` is for a short passage and `quotation`, which indents paragraphs, for a longer one.', code: tex`\begin{quote}
  A longer passage, set apart from the text around it.
\end{quote}`, words: 'blockquote citation passage indent', see: ['quote-with-source', 'quotation-marks'] },
  { id: 'quote-with-source', title: 'Long quotation with its source', names: tex`\blockquote displayquote`, needs: ['csquotes'], text: '`displayquote` takes the source in brackets. `\\blockquote` decides by length whether to set the text apart.', code: tex`\begin{displayquote}[Author, 2020, p.~12]
  A passage quoted word for word.
\end{displayquote}`, words: 'attribution blockquote citation', see: ['block-quote', 'cite-basic'] },
  { id: 'epigraph', title: 'A saying at the start of a chapter', names: tex`\epigraph`, needs: ['epigraph'], text: 'Prints a short quotation on the right, with a line and its source.', code: tex`\epigraph{Simplicity is a great virtue.}{E.\,W.\ Dijkstra}`, words: 'motto opening quote', see: ['block-quote'] },
  { id: 'poem', title: 'Verse', names: 'verse', text: 'End lines with `\\\\` and stanzas with an empty line.', code: tex`\begin{verse}
  The first line of a poem, \\
  the second line of a poem.

  A new stanza.
\end{verse}`, words: 'poetry poem song lyrics', see: ['block-quote', 'line-break'] },
  { id: 'footnote', title: 'Footnote', names: tex`\footnote`, text: 'Place it after the punctuation, with no space before it.', code: tex`This needs a remark.\footnote{Here it is.}`, words: 'note bottom of page annotation', see: ['footnote-table', 'footnote-symbols', 'cite-footnote', 'margin-note'] },
  { id: 'footnote-table', title: 'Footnotes in a table', names: tex`\footnotemark \tnote`, needs: ['booktabs', 'threeparttable'], text: 'Notes belong under the table itself, not at the bottom of the page. `threeparttable` sets them to the width of the table.', code: tex`\begin{table}
  \centering
  \begin{threeparttable}
    \caption{Results}
    \begin{tabular}{lr}
      \toprule
      Group & Mean \\
      \midrule
      A\tnote{1} & 4.2 \\
      \bottomrule
    \end{tabular}
    \begin{tablenotes}
      \item[1] Without the outlier.
    \end{tablenotes}
  \end{threeparttable}
\end{table}`, words: 'table notes legend asterisk', see: ['footnote', 'table'] },
  { id: 'footnote-symbols', title: 'Footnotes with symbols', names: tex`\fnsymbol`, place: 'preamble', text: 'Uses *, †, ‡ and so on instead of numbers. `\\alph` gives letters.', code: tex`\renewcommand{\thefootnote}{\fnsymbol{footnote}}`, words: 'asterisk dagger star style', see: ['footnote'] },
  { id: 'margin-note', title: 'Note in the margin', names: tex`\marginpar`, text: 'Prints a short note beside the line.', code: tex`Some text.\marginpar{\footnotesize A side note}`, words: 'side note sidenote aside', see: ['todo-notes', 'footnote'] },
  { id: 'babel', title: 'Language of the document', names: tex`babel \foreignlanguage \selectlanguage`, place: 'preamble', text: 'Sets hyphenation and words such as “Figure” and “Contents”. The last language listed is the main one. `\\foreignlanguage{german}{...}` marks a few words in another. Languages other than English may need their own TeX Live package, for example `texlive-lang-european` for Finnish.', code: tex`\usepackage[T1]{fontenc}
\usepackage[english]{babel}`, words: 'finnish german french spanish swedish translate locale international', see: ['babel-names', 'babel-no-language', 'quotation-marks', 'hyphenation'] },
  { id: 'babel-no-language', title: 'A language that is not installed', names: 'provide=*', place: 'preamble', text: 'With `provide=*`, babel uses its own basic data for the language, so words such as “Figure” are translated even when the language package is missing. Hyphenation may still be that of English.', code: tex`\usepackage[T1]{fontenc}
\usepackage[finnish, provide=*]{babel}`, words: 'unknown language error finnish ini', see: ['babel', 'error-unknown-language'] },
  { id: 'babel-names', title: 'Change words such as “Figure”', names: tex`\figurename \contentsname \addto`, place: 'preamble', needs: ['babel'], text: 'With `babel`, change the names inside `\\addto\\captionsenglish`, or they are set back at the start of the document. Without it, plain `\\renewcommand` is enough.', code: tex`\addto\captionsenglish{%
  \renewcommand{\figurename}{Fig.}%
  \renewcommand{\contentsname}{Table of Contents}}`, words: 'rename label contents bibliography title table', see: ['babel', 'caption-style'] },
  { id: 'date-format', title: 'Dates', names: tex`\today \DTMdate`, needs: ['datetime2'], text: '`\\today` prints the day of compiling in the document’s language. The `datetime2` package prints it and any other date in one style, year-month-day unless you choose another.', code: tex`Compiled on \today, written on \DTMdate{2025-03-14}.`, words: 'day month year time calendar', see: ['title-block'] },
] }
